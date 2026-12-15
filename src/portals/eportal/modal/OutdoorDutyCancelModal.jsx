import { useState } from "react";
import ModalPortal from "../../../shared/components/ModalPortal";
import { focusFirstInvalid } from "../../../shared/utils/focusFirstInvalid";
import { formatDashDate } from "../../../shared/utils/formatUtils";
import { notifySuccess } from "../../../shared/services/alertService";
import { handleError } from "../../../shared/services/errorHandler";
import { closeGPTicket } from "../services/outdoorDutyService";

// Same limit as GP_CANCEL_REMARKS_MAX in gp_save.php (bytes).
const MAX_BYTES = 400;
const byteLength = (text) => new TextEncoder().encode(text || "").length;

/*
 * Outdoor Duty list > Cancel Request, for a request already sent for authorization:
 * asks for the cancellation remarks, which are sent to the manager it was pending with.
 * Mounted only while open (OutdoorDuty.jsx).
 */
const OutdoorDutyCancelModal = ({ request, onClose, onSuccess }) => {
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const bytes = byteLength(remarks);

  const handleChange = (event) => {
    let value = event.target.value;
    while (byteLength(value) > MAX_BYTES) value = Array.from(value).slice(0, -1).join("");
    setRemarks(value);
    if (value.trim()) setError("");
  };

  const showError = (message) => {
    setError(message);
    focusFirstInvalid();
  };

  const submit = async () => {
    if (!remarks.trim()) {
      showError("Cancellation remarks are required");
      return;
    }
    setSaving(true);
    try {
      const response = await closeGPTicket({ ID: request.id, closeTicket: true, CANCEL_REMARKS: remarks.trim() });
      if (!response?.status) {
        showError(response?.message || "Unable to cancel the request.");
        return;
      }
      onClose();
      notifySuccess(response.message || "Outdoor Duty request cancelled successfully.");
      onSuccess?.();
    } catch (err) {
      handleError(err, {
        context: "Cancel outdoor duty request",
        fallback: "Unable to cancel the request.",
        notify: false,
        onError: showError,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal>
      <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">Cancel Outdoor Duty Request</h4>
              <button type="button" className="close" aria-label="Close" onClick={onClose} disabled={saving}>
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="modal-body">
              <p className="mb-1 fw-semibold">
                {formatDashDate(request.asonDate)} · {request.outType}
              </p>
              <p className="text-muted mb-3">
                This request is pending with your manager. It will be withdrawn, and your manager will be notified with
                the remarks below. This action cannot be undone.
              </p>
              <label className="form-label" htmlFor="od-cancel-remarks">
                Cancellation Remarks <span className="text-danger">*</span>
              </label>
              <textarea
                id="od-cancel-remarks"
                className={`form-control ${error ? "is-invalid" : ""}`}
                rows={4}
                value={remarks}
                onChange={handleChange}
                placeholder="Why are you cancelling this outdoor duty?"
                disabled={saving}
                autoFocus
              />
              {error && <div className="invalid-feedback d-block">{error}</div>}
              <div className="text-end small text-muted mt-1">
                {bytes} / {MAX_BYTES}
              </div>
            </div>

            <div className="modal-footer gap-2">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                Keep Request
              </button>
              <button type="button" className="btn btn-danger" onClick={submit} disabled={saving}>
                {saving ? "Cancelling..." : "Cancel Request"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default OutdoorDutyCancelModal;
