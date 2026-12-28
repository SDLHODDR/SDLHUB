import { useEffect, useRef, useState } from "react";
import ModalPortal from "../components/ModalPortal";
import SaveButton from "../components/buttons/SaveButton";
import CancelButton from "../components/buttons/CancelButton";
import { focusFirstInvalid } from "../utils/focusFirstInvalid";
import { notifySuccess } from "../services/alertService";
import { getErrorMessage } from "../services/errorHandler";
import { changePassword } from "../services/authService";

/*
 * Change password while logged in (profile menu, every portal): current password, new
 * password and confirmation. No OTP: change_password.php checks the current password and
 * saves the new one where forgot password does. The user stays logged in.
 * Same rules as forgot password: at least 8 characters, at most 18.
 */

const MIN_LENGTH = 8;
const MAX_LENGTH = 18;

const FIELDS = [
  { name: "current_password", label: "Current Password", placeholder: "Enter your current password", autoComplete: "current-password" },
  { name: "password", label: "New Password", placeholder: "Enter new password", autoComplete: "new-password" },
  { name: "confirm", label: "Confirm New Password", placeholder: "Enter new password again", autoComplete: "new-password" },
];

const validate = (form) => {
  const errors = {};
  if (!form.current_password) errors.current_password = "Please enter your current password.";
  if (!form.password) errors.password = "Please enter a new password.";
  else if (form.password.length < MIN_LENGTH) errors.password = `Password must be at least ${MIN_LENGTH} characters.`;
  else if (form.password.length > MAX_LENGTH) errors.password = `Please use ${MAX_LENGTH} characters or fewer.`;
  else if (form.current_password && form.password === form.current_password)
    errors.password = "The new password must be different from the current one.";
  if (!form.confirm) errors.confirm = "Please enter the new password again.";
  else if (form.password && form.confirm !== form.password) errors.confirm = "Passwords do not match.";
  return errors;
};

const ChangePasswordModal = ({ onClose }) => {
  const [form, setForm] = useState({ current_password: "", password: "", confirm: "" });
  const [show, setShow] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Esc closes (not while saving).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !saving) onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [saving]);

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: "" } : e));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      focusFirstInvalid(formRef.current);
      return;
    }

    setSaving(true);
    try {
      const res = await changePassword({ current_password: form.current_password, password: form.password });
      if (res?.status) {
        notifySuccess(res.message || "Your password has been changed.");
        onCloseRef.current();
        return;
      }
      // Shown under the field it is about (the current password, or the new one).
      const field = res?.data?.field === "password" ? "password" : res?.data?.field === "current_password" ? "current_password" : "form";
      setErrors({ [field]: res?.message || "Unable to change the password." });
      if (field !== "form") focusFirstInvalid(formRef.current);
    } catch (err) {
      setErrors({ form: getErrorMessage(err, "Unable to change the password.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal>
      <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-labelledby="change-password-title" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title" id="change-password-title">Change Password</h4>
              <button type="button" className="btn-close custom-btn-close p-0" onClick={onClose} aria-label="Close" disabled={saving}>
                <i className="ti ti-x" />
              </button>
            </div>
            <form ref={formRef} onSubmit={handleSubmit} noValidate>
              <div className="modal-body">
                {FIELDS.map((f) => (
                  <div className="mb-3" key={f.name}>
                    <label className="form-label" htmlFor={`chpwd-${f.name}`}>
                      {f.label} <span className="text-danger">*</span>
                    </label>
                    <div className="input-group">
                      <input
                        id={`chpwd-${f.name}`}
                        name={f.name}
                        type={show[f.name] ? "text" : "password"}
                        className={`form-control${errors[f.name] ? " is-invalid" : ""}`}
                        placeholder={f.placeholder}
                        autoComplete={f.autoComplete}
                        maxLength={f.name === "current_password" ? 50 : MAX_LENGTH}
                        value={form[f.name]}
                        onChange={(e) => setField(f.name, e.target.value)}
                        disabled={saving}
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setShow((s) => ({ ...s, [f.name]: !s[f.name] }))}
                        aria-label={show[f.name] ? `Hide ${f.label}` : `Show ${f.label}`}
                        tabIndex={-1}
                      >
                        <i className={`ti ${show[f.name] ? "ti-eye-off" : "ti-eye"}`} />
                      </button>
                    </div>
                    {errors[f.name] ? (
                      <div className="invalid-feedback d-block">{errors[f.name]}</div>
                    ) : (
                      f.name === "password" && (
                        <small className="d-block mt-1 text-muted">
                          {MIN_LENGTH} to {MAX_LENGTH} characters, different from the current password.
                        </small>
                      )
                    )}
                  </div>
                ))}
                {errors.form && <div className="alert alert-danger py-2 mb-0">{errors.form}</div>}
              </div>
              <div className="modal-footer gap-2">
                <CancelButton onClick={onClose} disabled={saving} />
                <SaveButton type="submit" isSubmitting={saving}>
                  Change Password
                </SaveButton>
              </div>
            </form>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default ChangePasswordModal;
