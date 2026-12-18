import { useState } from "react";
import { authTBRData, rejectTBRData } from "../services/ticketbookingService";
import { notifyError, notifySuccess } from "../../../shared/services/alertService";
import SDLFormField from "../../../shared/components/form/SDLFormField"
import SDLAuthorizationActionButtons from "../../../shared/components/buttons/SDLAuthorizationActionButtons";
import { handleError } from "../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../shared/utils/focusFirstInvalid";

// EPT_USER_TASKS.REMARKS is 200 BYTE (tb_auth_common.php TB_AUTH_REMARKS_MAX).
const AUTH_REMARKS_MAX = 200;

const TicketBookingAuthorizationModal = ({
  ticketbooking,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const getByteLength = (str) => new TextEncoder().encode(str || "").length;
  const [formData, setFormData] = useState(() => ({
    ID: ticketbooking.TRAN_CODE,
    TASK_ID: ticketbooking.ID,
    TRAN_CODE: ticketbooking.TRAN_CODE,
    CREATED_BY: ticketbooking.CREATED_BY,
    CREATED_ON: ticketbooking.CREATED_ON,
    empName: ticketbooking.REQUEST_FOR,
    TabId: ticketbooking.TASK_ID,
    REMARKS: ticketbooking.REMARKS,
    TRVL_DATE: ticketbooking.TRVL_DATE,
    TRVL_CLASS: ticketbooking.TRVL_CLASS,
    REQUEST_FOR: ticketbooking.REQUEST_FOR,
    TRVL_FROM_LOC: ticketbooking.TRVL_FROM_LOC,
    TRVL_TO_LOC: ticketbooking.TRVL_TO_LOC,
    TRVL_FT_NAME: ticketbooking.TRVL_FT_NAME,
    TRVL_FT_NO: ticketbooking.TRVL_FT_NO,
    TRVL_MODE: ticketbooking.TRVL_MODE,
    TTNT_ARVL_TIME: ticketbooking.TTNT_ARVL_TIME,
    TTNT_DEPR_TIME: ticketbooking.TTNT_DEPR_TIME,
  }));

  const [remarksError, setRemarksError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    let newValue = value;

    // Cut at the column size in bytes (Marathi / Hindi letters take 3 bytes each).
    if (name === "AUTH_REMARKS") {
      while (getByteLength(newValue) > AUTH_REMARKS_MAX) newValue = Array.from(newValue).slice(0, -1).join("");
      if (newValue.trim()) setRemarksError("");
    }

    setFormData((prev) => ({
      ...prev,
      [name]: newValue,
    }));
  };

  // Approve (A) or reject (R). A reject needs the reason (the employee is told it),
  // the same as the bulk reject on the authorization page.
  const decide = async (flag) => {
    if (flag === "R" && !(formData.AUTH_REMARKS || "").trim()) {
      setRemarksError("Enter the reason for rejection");
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    try {
      const apiCall = flag === "A" ? authTBRData : rejectTBRData;
      const response = await apiCall({ ...formData, authForm: true, flag });

      if (!response?.status) {
        notifyError(response?.message || "Unable to save the decision.");
        return; // keep modal open so user can retry
      }
      onClose?.();
      notifySuccess(flag === "A" ? "Request authorized successfully" : "Request rejected successfully");
      onSuccess?.(); // only refetch on actual success
    } catch (err) {
      handleError(err, {
        context: flag === "A" ? "Authorize ticket booking request" : "Reject ticket booking request",
        fallback: flag === "A" ? "Unable to authorize the request." : "Unable to reject the request.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className={`modal fade ${isOpen ? "show d-block" : ""}`}
        tabIndex="-1"
        aria-hidden={!isOpen}
        role="dialog"
        style={{
          backgroundColor: "rgba(0,0,0,0.5)",
        }}
      >
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content">
            {/* Header */}
            <div className="modal-header">
              <div
                style={{ display: "flex", alignItems: "center", gap: "10px" }}
              >
                <h4 className="modal-title">
                  <div>
                    Ticket Booking Request for &nbsp;
                    <span className="fw-semibold">
                      {formData.empName ?? ""}
                    </span>
                    <span
                      className="text-muted ms-2"
                      style={{ fontSize: "14px" }}
                    >
                      ({formData.TRVL_DATE || ""})
                    </span>
                  </div>
                </h4>
              </div>
              <button
                type="button"
                className="btn-close custom-btn-close p-0"
                onClick={onClose}
                aria-label="Close"
              >
                <i className="ti ti-x" />
              </button>
            </div>
            <form>
              {/* Body */}
              <div className="modal-body">
                <div className="row">
                  <SDLFormField label="mode" value={formData.TRVL_MODE || ""} />
                  <SDLFormField label="class" value={formData.TRVL_CLASS || ""} />
                </div>
                <div className="row">
                  <SDLFormField label="from" value={formData.TRVL_FROM_LOC || ""} />
                  <SDLFormField label="to" value={formData.TRVL_TO_LOC || ""} />
                </div>
                 <div className="row">
                  <SDLFormField label="departure time" value={formData.TTNT_DEPR_TIME || ""} />
                  <SDLFormField label="arrival time" value={formData.TTNT_ARVL_TIME || ""} />
                </div>
                <div className="row">
                  <SDLFormField label="flight/train name"
                    value={
                     <>
                      {formData.TRVL_FT_NAME || "-"} <b>({formData.TRVL_CLASS || "-"})</b>
                     </>
                  } />
                  <SDLFormField label="flight/train number" value={formData.TRVL_FT_NO || ""} />
                </div>
                <div className="row">
                  <div className="col-12">
                    <div className="form-group mb-3">
                      <SDLFormField label="remarks" value={formData.REMARKS || ""} />
                    </div>
                  </div>
                  
                </div>
                <div className="row">
                  <div className="col-12">
                    <div className="form-group mb-3">
                      <label className="form-label" htmlFor="tb-auth-remarks">
                        Auth Remarks: <span className="text-muted small">(required to reject)</span>
                      </label>
                      <textarea
                        id="tb-auth-remarks"
                        className={`form-control ${remarksError ? "is-invalid" : ""}`}
                        name="AUTH_REMARKS"
                        value={formData.AUTH_REMARKS || ""}
                        onChange={handleChange}
                      />
                      {remarksError && <div className="invalid-feedback">{remarksError}</div>}
                      <div className="char-counter">
                        {getByteLength(formData.AUTH_REMARKS || "")} / {AUTH_REMARKS_MAX}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              {/* Footer */}
              <div className="modal-footer">
                <SDLAuthorizationActionButtons
                  onAuthorize={() => decide("A")}
                  onReject={() => decide("R")}
                  loading={saving}
                />
                
              </div>
            </form>
          </div>
        </div>
      </div>
      {/* /Add Outdoor Duty */}
    </>
  );
};

export default TicketBookingAuthorizationModal;
