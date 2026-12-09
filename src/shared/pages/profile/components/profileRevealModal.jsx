import { useEffect, useRef, useState } from "react";

import ModalPortal from "../../../components/ModalPortal";
import {
  sendProfileRevealOtp,
  verifyProfileRevealOtp,
} from "../../../services/profile/profileService";
import { notifySuccess } from "../../../services/alertService";

/* =========================================================
   PROFILE REVEAL MODAL
   Key details (mobile, personal email, bank account, PAN,
   Aadhaar, UAN, ESI) are masked until the employee enters
   the OTP emailed to their official address.
========================================================= */

/* Mounted only while open (profile.jsx), so every opening starts clean. */
const ProfileRevealModal = ({ onClose, onVerified }) => {
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [stepError, setStepError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  const otpRef = useRef(null);

  /* resend countdown */
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const busy = sending || verifying;

  const handleSend = async () => {
    setSending(true);
    setStepError("");
    setOtpError("");
    try {
      const res = await sendProfileRevealOtp();
      if (!res?.status) {
        setStepError(res?.message || "Unable to send OTP.");
        if (res?.data?.resend_in) setResendIn(Number(res.data.resend_in));
        return;
      }
      setSentTo(res?.data?.email || "");
      setOtpSent(true);
      setOtp("");
      setResendIn(Number(res?.data?.resend_in) || 60);
      setTimeout(() => otpRef.current?.focus(), 0);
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
      notifySuccess(res?.message || "Verified.");
      onVerified?.(res?.data);
    } catch (err) {
      setOtpError(err?.message || "Unable to verify OTP.");
      otpRef.current?.focus();
    } finally {
      setVerifying(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      >
        <div className="modal-dialog modal-dialog-centered">
          <form className="modal-content" onSubmit={handleVerify} noValidate>
            <div className="modal-header">
              <div>
                <h5 className="modal-title mb-1">Show Protected Details</h5>
                <small className="text-muted">
                  Mobile, personal email, bank account, PAN, Aadhaar, UAN and ESI are hidden.
                  Verify with an OTP sent to your official email to view them.
                </small>
              </div>
              <button type="button" className="close" onClick={onClose} disabled={busy}>
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="modal-body">
              {!otpSent ? (
                <p className="mb-0">
                  We will email a 6-digit OTP to your official email address.
                </p>
              ) : (
                <>
                  <p className="mb-3">
                    OTP sent to <b>{sentTo || "your official email"}</b>. It is valid for 10 minutes.
                  </p>
                  <label className="form-label" htmlFor="profileRevealOtp">
                    OTP <span className="text-danger ms-1">*</span>
                  </label>
                  <input
                    id="profileRevealOtp"
                    ref={otpRef}
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    className={`form-control${otpError ? " is-invalid" : ""}`}
                    value={otp}
                    onChange={(e) => {
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                      if (otpError) setOtpError("");
                    }}
                    disabled={verifying}
                  />
                  {otpError && <div className="invalid-feedback d-block">{otpError}</div>}

                  <div className="mt-2 small">
                    {resendIn > 0 ? (
                      <span className="text-muted">Resend OTP in {resendIn}s</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-link p-0 small"
                        onClick={handleSend}
                        disabled={busy}
                      >
                        Resend OTP
                      </button>
                    )}
                  </div>
                </>
              )}

              {stepError && <div className="text-danger small mt-3">{stepError}</div>}
            </div>

            <div className="modal-footer gap-2">
              {!otpSent ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSend}
                  disabled={busy || resendIn > 0}
                >
                  {sending ? "Sending..." : "Send OTP"}
                </button>
              ) : (
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {verifying ? "Verifying..." : "Verify & Show"}
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};

export default ProfileRevealModal;
