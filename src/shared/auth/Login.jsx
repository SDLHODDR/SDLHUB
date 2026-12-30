import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { getCaptcha, login, logoutAPI, normalizeUser } from "../services/authService";
import AuthContext from "./AuthContext";
import { LOGOS, IMAGES } from "../assets/assets";
import { getPendingPolicies } from "../services/policyEndorsement";
import { API_MESSAGES } from "../services/apiMessages";
import { confirmAction } from "../services/alertService";
import { guestHome } from "../config/guestAccess";

const Login = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loginCode, setLoginCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(() => {
    const session = new URLSearchParams(window.location.search).get("session");
    if (session === "replaced") return API_MESSAGES.SESSION_REPLACED;
    if (session === "expired") return API_MESSAGES.UNAUTHORIZED;
    return "";
  });
  const [loading, setLoading] = useState(false);
  const [captcha, setCaptcha] = useState("");
  const [captchaImage, setCaptchaImage] = useState("");
  const [captchaLoading, setCaptchaLoading] = useState(true);
  const { setUser } = useContext(AuthContext);
  const captchaInputRef = useRef(null);

  // Each image can be used for one login attempt only, so a new one is
  // loaded after every failed attempt.
  const requestCaptcha = () =>
    getCaptcha()
      .then((res) => setCaptchaImage(res?.status ? res.data?.image || "" : ""))
      .catch(() => setCaptchaImage(""))
      .finally(() => setCaptchaLoading(false));

  const loadCaptcha = () => {
    setCaptcha("");
    setCaptchaLoading(true);
    requestCaptcha();
  };

  useEffect(() => {
    requestCaptcha();
    // Runs once, on opening the login page.
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedCode = loginCode.trim();

    if (!trimmedCode || !password.trim()) {
      setError("Login code and password are required");
      return;
    }

    if (!captcha.trim()) {
      setError("Please answer the sum.");
      captchaInputRef.current?.focus();
      return;
    }

    let loggedIn = false;

    try {
      setLoading(true);

      const credentials = { login_code: trimmedCode, password };
      let response;

      try {
        response = await login({ ...credentials, captcha: captcha.trim() });
      } catch (err) {
        // Correct login, but an earlier session is still open (other device, or a
        // browser / computer that crashed): offer to end it and continue here.
        if (!err?.response?.data?.data?.can_takeover) throw err;

        const confirmed = await confirmAction(
          "Already Logged In",
          "Your account is already logged in on another device or browser. Do you want to log out there and continue here?",
          { note: "Any unsaved work there will be lost." },
        );
        if (!confirmed) {
          setError(err.response.data.message);
          return;
        }

        response = await login({ ...credentials, takeover: true });
      }

      if (!response?.status) {
        setError(response?.message || "Invalid login");
        return;
      }

      loggedIn = true;

      const { user, csrf_token } = response.data || {}; //redirect

      if (csrf_token) {
        //sessionStorage.setItem("csrf_token", csrf_token);
        localStorage.setItem("csrf_token", csrf_token);
      }

      const normalizedUser = normalizeUser(user);

      // Store auth data
      localStorage.setItem("user", JSON.stringify(normalizedUser));

      // Set user in context
      setUser(normalizedUser);

      // Optional: redirect
      // navigate(redirect || "/eportal/dashboard");

      // Guest users (outside the company) don't accept the company policies: straight to their pages.
      if (normalizedUser.isGuest) {
        sessionStorage.removeItem("HAS_PENDING_POLICY");
        navigate(guestHome(normalizedUser), { replace: true });
        return;
      }

      /*
      ====================================
      CHECK MANDATORY PENDING POLICIES
      ====================================
      */

      // The login succeeded but the user cannot go on: end that session again,
      // so the idle timer stops and it does not block the next login
      // (one session per user).
      const undoLogin = async () => {
        loggedIn = false;
        try {
          await logoutAPI();
        } catch {
          // The session also ends on its own after the idle timeout.
        }
        localStorage.removeItem("user");
        localStorage.removeItem("csrf_token");
        setUser(null);
      };

      try {
        const policyRes = await getPendingPolicies();

        if (!policyRes?.status) {
          await undoLogin();
          setError(policyRes?.message || "Unable to verify policy acceptance.");
          return;
        }

        const { count = 0, policies = [] } = policyRes.data || {};

        if (count > 0 && policies.length > 0) {
          sessionStorage.setItem("HAS_PENDING_POLICY", "true");

          navigate("/policy-acceptance", {
            replace: true,
          });

          return;
        }

        sessionStorage.removeItem("HAS_PENDING_POLICY");

        navigate("/eportal/dashboard", {
          replace: true,
        });
      } catch (err) {
        console.error("Policy verification failed", err);

        await undoLogin();
        setError(
          err?.response?.data?.message ||
          err?.message ||
          "Unable to verify policy acceptance. Please try again."
        );

        return;
      }
    } catch (err) {
      console.error("Login error:", err);
      setError(
        err?.response?.data?.message || "Server error. Please try again.",
      );
    } finally {
      setLoading(false);
      if (!loggedIn) {
        // New sum for the next attempt; put the cursor where it must be typed.
        loadCaptcha();
        captchaInputRef.current?.focus();
      }
    }
  };

  return (
    <div className="account-content">
      <div className="row login-wrapper m-0">
        {/* LEFT LOGIN FORM */}
        <div className="col-lg-6 p-0">
          <div className="login-content">
            <form autoComplete="off" onSubmit={handleSubmit}>
              <div className="login-userset">
                <div className="login-logo logo-normal mb-3">
                  <img src={LOGOS.MAIN} alt="Logo" className="login-logo" />
                </div>

                <div className="login-userheading mb-4">
                  <h3>Sign In</h3>
                  <h4>Access the SDL modules with employee code and password.</h4>
                </div>

                {/* Employee Code */}
                <div className="mb-3">
                  <label className="form-label">Employee Code</label>
                  <div className="input-group">
                    <input name="username"
                      type="text"
                      autoFocus
                      className="form-control"
                      placeholder="Enter employee code"
                      value={loginCode}
                      onChange={(e) => setLoginCode(e.target.value)}
                    />
                  </div>
                </div>

                {/* Password */}
                <div className="mb-3">
                  <label className="form-label">Password</label>
                  <div className="pass-group">
                    <input name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter password"
                      className="pass-input form-control"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    {/* Mouse only: Tab goes from password straight to the captcha */}
                    <span
                      role="button"
                      tabIndex={-1}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="ti toggle-password text-gray-9"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      <i
                        className={`ti ${showPassword ? "ti-eye" : "ti-eye-off"}`}
                      />
                    </span>
                  </div>
                </div>

                {/* Captcha: image, refresh and code on one line */}
                <div className="mb-3 d-flex align-items-center justify-content-center gap-2">
                  <div
                    className="rounded bg-white d-flex align-items-center justify-content-center flex-shrink-0 overflow-hidden"
                    style={{ width: 184, height: 48 }}
                  >
                    {captchaLoading ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : captchaImage ? (
                      <img
                        src={captchaImage}
                        alt="Captcha: solve the sum"
                        width={184}
                        height={48}
                        className="rounded"
                        draggable={false}
                      />
                    ) : (
                      <small className="text-danger px-2 text-center">
                        Unable to load captcha
                      </small>
                    )}
                  </div>
                  {/* Mouse only: Tab goes from password straight to the captcha */}
                  <button
                    type="button"
                    tabIndex={-1}
                    className="btn btn-link text-secondary p-0 lh-1 flex-shrink-0 text-decoration-none"
                    style={{ fontSize: 22 }}
                    onClick={loadCaptcha}
                    disabled={captchaLoading || loading}
                    title="Get a new sum"
                    aria-label="Get a new sum"
                  >
                    <i className="ti ti-refresh" />
                  </button>
                  <input
                    ref={captchaInputRef}
                    id="login-captcha"
                    name="captcha"
                    type="text"
                    className="form-control border-0 shadow-none text-center fw-semibold flex-shrink-0"
                    style={{
                      width: 90,
                      height: 48,
                      background: "#e8f0fe",
                      letterSpacing: "0.1em",
                      fontSize: 18,
                    }}
                    placeholder="?"
                    aria-label="Answer to the sum"
                    title="Answer to the sum"
                    value={captcha}
                    maxLength={3}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => setCaptcha(e.target.value.replace(/\D/g, ""))}
                  />
                </div>

                {/* Tab order: Sign In before Forgot password. The DOM has Sign In
                    first; "order-*" keeps the visual order: Forgot, error, Sign In. */}
                <div className="d-flex flex-column">
                {/* ERROR */}
                {error && (
                  <div className="alert alert-danger py-2">{error}</div>
                )}

                {/* Submit */}
                <div className="form-login mt-3 order-last">
                  <button
                    type="submit"
                    className="btn btn-login w-100"
                    disabled={loading}
                  >
                    {loading && (
                      <span
                        className="spinner-border spinner-border-sm me-2"
                        role="status"
                      />
                    )}
                    {loading ? "Signing In..." : "Sign In"}
                  </button>
                </div>

                {/* Forgot password (shown above the error and Sign In) */}
                <div className="form-login authentication-check order-first">
                  <div className="row">
                    <div className="col-12 text-end">
                      <Link className="forgot-link" to={"/forgot-password"}>
                        Forgot Password?
                      </Link>
                    </div>
                  </div>
                </div>
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* RIGHT IMAGE */}
        <div className="col-lg-6 p-0">
          <div className="login-img">
            <img src={IMAGES.AUTHENTICATION} alt="Login visual" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
