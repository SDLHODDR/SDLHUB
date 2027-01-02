import { useState, useEffect } from "react";
import AuthContext from "./AuthContext";
import SessionTimeoutGuard from "./SessionTimeoutGuard";
import {
  checkSession,
  normalizeUser,
  logoutAPI,
} from "../services/authService";
import { cancelAllRequests } from "../services/requestManager";
import { clearLoginStorage } from "../utils/clearStorage";
import { redirectToLogin } from "../services/api";
import SDLPageLoader from "../components/SDLPageLoader"

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const validateSession = async () => {
      try {
        setLoading(true);

        const res = await checkSession();

        if (res?.csrf_token) {
          localStorage.setItem("csrf_token", res.csrf_token);
        } else if (!res?.logged_in) {
          localStorage.removeItem("csrf_token");
        }

        // Signed in again elsewhere: say so on the login page.
        if (!res?.logged_in && res?.reason === "replaced" && redirectToLogin("replaced")) {
          return;
        }

        if (isMounted) {
          setUser(res?.logged_in ? normalizeUser(res) : null);
        }
      } catch (err) {
        console.error("Auth error:", err);

        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    validateSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const logout = async () => {
    try {
      cancelAllRequests();
      await logoutAPI();
    } catch (err) {
      console.error("Logout error:", err);
    } finally {
      setUser(null);
      clearLoginStorage();
      window.location.href = "/";
    }
  };
  
  if (loading) {
    return (
      <div className="d-flex align-items-center justify-content-center vh-100">
        <div className="text-center">
          <SDLPageLoader />
          <div className="fw-semibold">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, setUser, logout, loading }}>
      {user && <SessionTimeoutGuard />}
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
