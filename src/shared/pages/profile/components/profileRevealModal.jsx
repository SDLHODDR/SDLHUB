import { useEffect, useRef, useState } from "react";

import ModalPortal from "../../../components/ModalPortal";
import {
  sendProfileRevealOtp,
  verifyProfileRevealOtp,
} from "../../../services/profile/profileService";
import { notifySuccess } from "../../../services/alertService";
import CancelButton from "../../../components/buttons/CancelButton";

/* =========================================================
   PROFILE REVEAL MODAL
   Key details (mobile, personal email, bank account, PAN,
   Aadhaar, UAN, ESI) are masked until the employee enters
   the OTP emailed to their official address.
========================================================= */

// What stays masked until the OTP is verified (config/profileMask.php)
const PROTECTED = [
  { label: "Mobile", icon: "ti-device-mobile" },
  { label: "Personal Email", icon: "ti-mail" },
  { label: "Bank Account", icon: "ti-building-bank" },
  { label: "PAN", icon: "ti-id" },
  { label: "Aadhaar", icon: "ti-fingerprint" },
  { label: "UAN", icon: "ti-briefcase" },
  { label: "ESI", icon: "ti-first-aid-kit" },
];

/* Mounted only while open (profile.jsx), so every opening starts clean. */
const ProfileRevealModal = ({ onClose, onVerified }) => {
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [stepError, setStepError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [validMinutes, setValidMinutes] = useState(10);
  // "sent" = a new OTP was emailed now; "pending" = one sent less than a minute ago is still valid
  const [otpState, setOtpState] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  // OTP accepted, the unmasked profile is being loaded (profile.jsx closes the popup after)
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  const otpRef = useRef(null);
  const otpSent = otpState !== "";

  /* resend countdown */
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const busy = sending || verifying || loadingDetails;

  const showOtpBox = (state, data) => {
    setOtpState(state);
    setSentTo(data?.email || "");
    if (data?.valid_minutes) setValidMinutes(Number(data.valid_minutes));
    setResendIn(Number(data?.resend_in) || 60);
    setTimeout(() => otpRef.current?.focus(), 0);
  };

  const handleSend = async () => {
    setSending(true);
    setStepError("");
    setOtpError("");
    try {
      const res = await sendProfileRevealOtp();
      if (!res?.status) {
        // Asked again within a minute: the OTP already sent still works, so ask for it.
        if (res?.data?.otp_pending) {
          showOtpBox("pending", res.data);
          return;
        }
        setStepError(res?.message || "Unable to send OTP.");
        if (res?.data?.resend_in) setResendIn(Number(res.data.resend_in));
        return;
      }
      // Development server ([otp] debug = 1): no email is sent, the OTP comes back here.
      if (import.meta.env.DEV && res?.data?.test_otp) {
        console.info(`[DEV] Profile OTP: ${res.data.test_otp}`);
      }
      setOtp("");
      showOtpBox("sent", res?.data);
    } catch (err) {
      setStepError(err?.message || "Unable to send OTP.");
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async (e) => {
    e?.preventDefault();
    const value = otp.trim();

    if (!/^\d{6}$/.test(value)) {
      setOtpError(value === "" ? "OTP is required." : "Enter the 6-digit OTP.");
      otpRef.current?.focus();
      return;
    }

    setVerifying(true);
    setOtpError("");
    setStepError("");
    try {
      const res = await verifyProfileRevealOtp(value);
      if (!res?.status) {
        setOtpError(res?.message || "Unable to verify OTP.");
        otpRef.current?.focus();
        return;
      }
      setVerifying(false);
      setLoadingDetails(true);
      await onVerified?.(res?.data);
      notifySuccess(res?.message || "Verified.");
      return;
    } catch (err) {
      setOtpError(err?.message || "Unable to verify OTP.");
      otpRef.current?.focus();
    } finally {
      setVerifying(false);
    }
  };

  const email = sentTo || "your official email";

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      >
        <div className="modal-dialog modal-dialog-centered prv-dialog">
          <form className="modal-content prv-modal" onSubmit={handleVerify} noValidate>
            <div className="modal-header prv-header">
              <div className="prv-header-icon" aria-hidden="true">
                <i className={`ti ${otpSent ? "ti-mail-check" : "ti-shield-lock"}`} />
              </div>
              <div className="prv-header-text">
                <h5 className="modal-title">Show Protected Details</h5>
                <p className="prv-subtitle">
                  {otpSent
                    ? "Enter the OTP from your official email to view your details."
                    : "Some details are hidden for your privacy. Verify it's you to view them."}
                </p>
              </div>
              <button type="button" className="close" onClick={onClose} disabled={busy} aria-label="Close">
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="modal-body prv-body">
              {loadingDetails ? (
                <div className="prv-loading" role="status" aria-live="polite">
                  <div className="prv-loading-icon">
                    <i className="ti ti-circle-check" aria-hidden="true" />
                  </div>
                  <div className="prv-loading-title">OTP verified</div>
                  <div className="prv-loading-text">
                    <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                    Loading your details...
                  </div>
                </div>
              ) : !otpSent ? (
                <>
                  <div className="prv-label">Hidden details</div>
                  <div className="prv-chips">
                    {PROTECTED.map((item) => (
                      <span key={item.label} className="prv-chip">
                        <i className={`ti ${item.icon}`} aria-hidden="true" />
                        {item.label}
                      </span>
                    ))}
                  </div>
                  <div className="prv-note">
                    <i className="ti ti-mail" aria-hidden="true" />
                    <span>
                      We will email a <strong>6-digit OTP</strong> to your official email address.
                      It is valid for {validMinutes} minutes.
                    </span>
                  </div>
                </>
              ) : (
                <>
                  {otpState === "pending" ? (
                    <div className="prv-note prv-note--warn">
                      <i className="ti ti-clock-hour-4" aria-hidden="true" />
                      <span>
                        An OTP was already sent to <strong>{email}</strong> less than a minute ago.
                        Please enter that OTP below.
                      </span>
                    </div>
                  ) : (
                    <div className="prv-note prv-note--ok">
                      <i className="ti ti-mail-check" aria-hidden="true" />
                      <span>
                        OTP sent to <strong>{email}</strong>. It is valid for {validMinutes} minutes.
                      </span>
                    </div>
                  )}

                  <label className="form-label prv-label mt-3" htmlFor="profileRevealOtp">
                    Enter OTP <span className="text-danger">*</span>
                  </label>
                  <input
                    id="profileRevealOtp"
                    ref={otpRef}
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="••••••"
                    className={`form-control prv-otp${otpError ? " is-invalid" : ""}`}
                    value={otp}
                    onChange={(e) => {
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                      if (otpError) setOtpError("");
                    }}
                    disabled={verifying}
                  />
                  {otpError && <div className="invalid-feedback d-block prv-error">{otpError}</div>}

                  <div className="prv-resend">
                    <span className="text-muted">Didn&apos;t get the email? Check your spam folder.</span>
                    {resendIn > 0 ? (
                      <span className="text-muted">Resend in {resendIn}s</span>
                    ) : (
                      <button type="button" className="btn btn-link p-0 prv-resend-btn" onClick={handleSend} disabled={busy}>
                        <i className="ti ti-refresh me-1" aria-hidden="true" />
                        Resend OTP
                      </button>
                    )}
                  </div>
                </>
              )}

              {stepError && !loadingDetails && (
                <div className="prv-error mt-3 text-danger">
                  <i className="ti ti-alert-circle me-1" aria-hidden="true" />
                  {stepError}
                </div>
              )}
            </div>

            {!loadingDetails && (
            <div className="modal-footer prv-footer">
              {!otpSent ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSend}
                  disabled={busy || resendIn > 0}
                >
                  <i className="ti ti-send me-1" aria-hidden="true" />
                  {sending ? "Sending..." : "Send OTP"}
                </button>
              ) : (
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <i className="ti ti-lock-open me-1" aria-hidden="true" />
                  {verifying ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
                      Verifying...
                    </>
                  ) : (
                    "Verify & Show"
                  )}
                </button>
              )}
              <CancelButton onClick={onClose} disabled={busy} />
            </div>
            )}
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};

export default ProfileRevealModal;
