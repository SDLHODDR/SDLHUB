import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getGPDataDetails, authGPData, rejectGPData, closeTaskData } from "../services/outdoorDutyService";
import { notifyError, notifySuccess } from "../../../shared/services/alertService";
import SDLAuthorizationActionButtons from "../../../shared/components/buttons/SDLAuthorizationActionButtons";
import AttendanceLogForOD from "./AttendanceLogForOD";
import OutdoorDutyAttachments from "./OutdoorDutyAttachments";
import { handleError } from "../../../shared/services/errorHandler";
import { sanitizeHtml } from "../../../shared/utils/safeHtml";
import { formatDashDate } from "../../../shared/utils/formatUtils";
import "../assets/css/leaveAuthorization.css";
import "../assets/css/outdoorDutyPopup.css";

const initials = (name) =>
  String(name || "").trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();

// Status of the request itself: normally pending, but a task can stay open after a decision.
const REQUEST_STATUS = {
  A: { text: "Approved", cls: "la-pill-ok" },
  R: { text: "Rejected", cls: "la-pill-danger" },
  X: { text: "Cancelled", cls: "la-pill-danger" },
};

// Auth remarks are saved in EPT_USER_TASKS / EPT_USER_TASKS_LOG.REMARKS (500 BYTE).
const MAX_AUTH_REMARKS_BYTES = 500;

const OutdoorDutyAuthorizationModal = ({
  outddorduty,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const location = useLocation();
  const segments = location.pathname.split("/").filter(Boolean);
  const currentTaskId = segments[segments.length - 1]; // "21" or "349"
  // read-only review of the post meeting remarks (task 21, also opened from Pending Authorizations)
  const isPostRemarksView = currentTaskId === "21" || String(outddorduty?.TASK_ID) === "21";

  const [gpAttdData, setGPAttdData] = useState({});
  const [saving, setSaving] = useState(false);

  const getByteLength = (str) => new TextEncoder().encode(str || "").length;

  const [formData, setFormData] = useState(() => ({
    ID: outddorduty.TRAN_CODE,
    TASK_ID: outddorduty.ID,
    TRAN_CODE: outddorduty.TRAN_CODE,
    OUT_TYPE: outddorduty.OUT_TYPE,
    empName: outddorduty.REQUEST_FOR,
    empCode: outddorduty.DETAILS?.EMP_CODE,
    TabId: outddorduty.TASK_ID,
    REMARKS: outddorduty.REMARKS,
    POST_REMARKS: outddorduty.POST_REMARKS,
    GPASS_DATE: outddorduty.GPASS_DATE,
  }));

  const fetchGPAttdData = async (frmDt) => {
    try {
      const response = await getGPDataDetails({
        emp_code: frmDt?.DETAILS?.EMP_CODE || null,
        gpass_date: frmDt.GPASS_DATE || null,
        out_type: frmDt.OUT_TYPE || null,
        getGpAttddata: true,
      });
      if (response.status) {
        setGPAttdData(response.data || {});
      } else {
        notifyError(response?.message || `Unable to fetch Emp Attendance.`);
      }
    } catch (error) {
      handleError(error, { context: "Load employee attendance", fallback: "Unable to fetch Emp Attendance." });
    }
  };

  useEffect(() => {
    // Skip the attendance fetch entirely in the read-only Post Remarks view
    if (!isPostRemarksView) {
      fetchGPAttdData(outddorduty);
    }
  }, [outddorduty, isPostRemarksView]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    let newValue = value;

    // Auth remarks: EPT_USER_TASKS / EPT_USER_TASKS_LOG.REMARKS are 500 BYTES - cut by bytes.
    if (["REMARKS", "POST_REMARKS", "AUTH_REMARKS"].includes(name)) {
      const encoder = new TextEncoder();
      while (encoder.encode(newValue).length > MAX_AUTH_REMARKS_BYTES) {
        newValue = Array.from(newValue).slice(0, -1).join("");
      }
    }

    setFormData((prev) => ({
      ...prev,
      [name]: newValue,
    }));
  };

  /*
   * Server refusals carry a useful message ("already approved", "not pending with
   * you" ...). A 409 means the row is stale: close the popup and reload the list
   * so it disappears.
   */
  const handleActionError = (err, context, fallback) => {
    handleError(err, { context, fallback });
    if (err?.status === 409) {
      onClose?.();
      onSuccess?.();
    }
  };

  const handleReject = async () => {
    try {
      const response = await rejectGPData({
        ...formData,
        authForm: true,
        flag: "R",
      });

      if (!response?.status) {
        notifyError(response?.message || "Unable to reject the request.");
        return;
      }

      onClose?.();
      notifySuccess("Request rejected successfully");
      onSuccess?.();
    } catch (err) {
      handleActionError(err, "Reject outdoor duty request", "Unable to reject the request.");
    }
  };

  const handleAuthorize = async () => {
    try {
      const response = await authGPData({
        ...formData,
        authForm: true,
        flag: "A",
      });

      if (!response?.status) {
        notifyError(response?.message || "Unable to authorize the request.");
        return;
      }
      onClose?.();
      notifySuccess("Request authorized successfully");
      onSuccess?.();
    } catch (err) {
      handleActionError(err, "Authorize outdoor duty request", "Unable to authorize the request.");
    }
  };

  const handleCloseTask = async () => {
    setSaving(true);
    try {
      const response = await closeTaskData({
        ...formData,
        closeTask: true,
      });

      if (!response?.status) {
        notifyError(response?.message || "Unable to close the request.");
        return;
      }
      onClose?.();
      notifySuccess(response?.message || "Marked as read.");
      onSuccess?.();
    } catch (err) {
      handleActionError(err, "Close outdoor duty review", "Unable to close the request.");
    } finally {
      setSaving(false);
    }
  };

  const hasGpAttdInfo =
  gpAttdData && gpAttdData.keyRt && gpAttdData.valRt;

  const status = isPostRemarksView
    ? { text: "Pending review", cls: "la-pill-warn" }
    : REQUEST_STATUS[outddorduty.DETAIL_STATUS] || { text: "Pending approval", cls: "la-pill-warn" };

  return (
    <>
      <div
        className={`modal fade la-modal od-popup ${isOpen ? "show d-block" : ""}`}
        tabIndex="-1"
        aria-hidden={!isOpen}
        role="dialog"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      >
        {/* wide for the post meeting remarks review; standard for approve / reject */}
        <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable${isPostRemarksView ? " modal-lg" : ""}`}>
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">
                {isPostRemarksView ? "Review Post Meeting Remarks" : "Outdoor Duty Authorization"}
              </h4>
              <button
                type="button"
                className="btn-close custom-btn-close p-0"
                onClick={onClose}
                aria-label="Close"
              >
                <i className="ti ti-x" />
              </button>
            </div>

            <div className="modal-body">
                <div className="la-panel">
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div className="la-person">
                      <div className="la-avatar" aria-hidden="true">{initials(formData.empName)}</div>
                      <div>
                        <div className="la-person-name">{formData.empName || "-"}</div>
                        <div className="la-person-sub">Outdoor duty on {formatDashDate(formData.GPASS_DATE)}</div>
                      </div>
                    </div>
                    <span className={`la-pill ${status.cls}`}>{status.text}</span>
                  </div>
                  <div className="la-facts">
                    <div className="la-fact">
                      <div className="la-fact-label">Out type</div>
                      <div className="la-fact-value">{outddorduty.OUT_TYPE_TEXT || outddorduty.OUT_TYPE || "-"}</div>
                    </div>
                    <div className="la-fact">
                      <div className="la-fact-label">Purpose</div>
                      <div className="la-fact-value">{formData.REMARKS || "-"}</div>
                    </div>
                  </div>
                </div>

                {isPostRemarksView && (
                  <>
                    <div className="la-panel">
                      <h6>Post meeting remarks</h6>
                      {formData.POST_REMARKS ? (
                        <div
                          className="od-view-html"
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(formData.POST_REMARKS) }}
                        />
                      ) : (
                        <p className="la-note mb-0">Not submitted yet.</p>
                      )}
                      <OutdoorDutyAttachments requestId={outddorduty.TRAN_CODE} value={outddorduty.POST_REMARKS_DOC} />
                    </div>
                    <AttendanceLogForOD requestId={outddorduty.TRAN_CODE} />
                  </>
                )}

                {/* Auth Remarks + attendance info: only in the /349 action view */}
                {!isPostRemarksView && (
                  <div className="la-panel">
                    {hasGpAttdInfo && (
                      <p className="mb-2">
                        <span className="la-note">{gpAttdData.keyRt}: </span>
                        <strong>{gpAttdData.valRt}</strong>
                      </p>
                    )}
                    <label className="form-label" htmlFor="OD_AUTH_REMARKS">Authorization remarks</label>
                    <textarea
                      id="OD_AUTH_REMARKS"
                      className="form-control"
                      name="AUTH_REMARKS"
                      rows={3}
                      value={formData.AUTH_REMARKS || ""}
                      onChange={handleChange}
                    />
                    <div className="char-counter">
                      {getByteLength(formData.AUTH_REMARKS || "")} / {MAX_AUTH_REMARKS_BYTES}
                    </div>
                  </div>
                )}
            </div>

              {/* Authorize / Reject: only in the /349 action view */}
              <div className="modal-footer">
                {isPostRemarksView ? (
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={handleCloseTask}
                    disabled={saving || !formData.POST_REMARKS?.trim()}
                  >
                    <i className="ti ti-checks me-1" />
                    {saving ? "Processing..." : "Mark as Read"}
                  </button>
                ) : (
                  <SDLAuthorizationActionButtons
                    onAuthorize={handleAuthorize}
                    onReject={handleReject}
                  />
                )}
              </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default OutdoorDutyAuthorizationModal;