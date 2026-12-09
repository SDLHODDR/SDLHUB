import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getGPDataDetails, authGPData, rejectGPData, closeTaskData } from "../services/outdoorDutyService";
import { notifyError, notifySuccess } from "../../../shared/services/alertService";
import SDLAuthorizationActionButtons from "../../../shared/components/buttons/SDLAuthorizationActionButtons";
import AttendanceLogForOD from "./AttendanceLogForOD";
import { DOC_FOLDERS, downloadUrl } from "../../../shared/config/documentPaths";
import { handleError } from "../../../shared/services/errorHandler";
import { sanitizeHtml } from "../../../shared/utils/safeHtml";

// Auth remarks are saved in EPT_USER_TASKS / EPT_USER_TASKS_LOG.REMARKS (500 BYTE).
const MAX_AUTH_REMARKS_BYTES = 500;

const OutdoorDutyAuthorizationModal = ({
  outddorduty,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const OUT_TYPE_LABELS = {
    OI: "In/Out same day",
    OD: "Out for full day",
    FO: "First Half Out",
    SO: "Second Half Out",
    FW: "Field Work",
    TO: "Tour",
    "": "-",
  };

  const location = useLocation();
  const segments = location.pathname.split("/").filter(Boolean);
  const currentTaskId = segments[segments.length - 1]; // "21" or "349"
  // read-only review of the post meeting remarks (task 21, also listed on the 349 page)
  const isPostRemarksView = currentTaskId === "21" || String(outddorduty?.TASK_ID) === "21";

  const [gpAttdData, setGPAttdData] = useState({});

  const getByteLength = (str) => new TextEncoder().encode(str || "").length;

  const buildFileUrl = (path) => {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path; // already a full URL, don't double-prefix
  return downloadUrl(path);
};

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
    ATTACHMENT_URL: buildFileUrl(outddorduty.POST_REMARKS_DOC),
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
    }
  };

  const attachmentFileName = formData.ATTACHMENT_URL
  ? formData.ATTACHMENT_URL.split("/").pop()
  : "";

  const attachmentUrl = attachmentFileName
    ? downloadUrl(`${DOC_FOLDERS.GATEPASS}/${attachmentFileName}`)
    : "";

  const hasGpAttdInfo =
  gpAttdData && gpAttdData.keyRt && gpAttdData.valRt;

  return (
    <>
      <div
        className={`modal fade ${isOpen ? "show d-block" : ""}`}
        tabIndex="-1"
        aria-hidden={!isOpen}
        role="dialog"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      >
        {/* wide for the post meeting remarks review; standard for approve / reject */}
        <div className={`modal-dialog modal-dialog-centered${isPostRemarksView ? " modal-lg" : ""}`}>
          <div className="modal-content">
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <h4 className="modal-title">
                  <div>
                    {formData.TabId == 21
                      ? "Post Meeting Remarks Review Request for "
                      : "OutDoor Duty Request for "}
                    &nbsp;
                    <span className="fw-semibold">{formData.empName ?? ""}</span>
                    <span className="text-muted ms-2" style={{ fontSize: "14px" }}>
                      ({formData.GPASS_DATE || ""})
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
              <div className="modal-body">
                <div className="row">
                  <div className="col-md-6">
                    <div className="mb-3">
                      <label className="fw-semibold">Out Type :</label>
                      <span className="ms-2">{OUT_TYPE_LABELS[formData.OUT_TYPE || ""]}</span>
                    </div>
                  </div>
                </div>

                <div className="row">
                  <div className="col-md-12">
                    <div className="mb-3">
                      <label className="form-label fw-semibold">Remarks :</label>
                      <span className="ms-2">{formData.REMARKS || ""}</span>
                    </div>
                  </div>
                </div>

                {/* Post Remarks + Attachment: only in the /21 read-only view */}
                {isPostRemarksView && (
                  <>
                    {formData.POST_REMARKS && (
                      <div className="row">
                        <div className="col-md-12">
                          <div className="mb-3">
                            <label className="form-label fw-semibold">Post Meeting Remarks :</label>
                            <div
                              className="od-view-html mt-1"
                              dangerouslySetInnerHTML={{ __html: sanitizeHtml(formData.POST_REMARKS) }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {formData.ATTACHMENT_URL && (
                      <div className="row">
                        <div className="col-md-12">
                          <div className="mb-3">
                            <label className="form-label fw-semibold">Attachment :</label>
                            <span className="ms-2 d-inline-flex gap-3 align-items-center">
                              <span className="text-muted">{attachmentFileName}</span>
                              <a
                                href={attachmentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <i className="ti ti-eye me-1" />
                                View
                              </a>
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                    {formData.TabId == 21 && (
                      <div className="row">
                         <div className="col-12">
                          <AttendanceLogForOD
                            empCode={formData.empCode}
                            gpassDate={formData.GPASS_DATE}
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Auth Remarks + attendance info: only in the /349 action view */}
                {!isPostRemarksView && (
                  <>
                    <div className="row">
                      <div className="col-12">
                        <div className="form-group mb-3">
                          <label className="form-label">Auth Remarks:</label>
                          <textarea
                            className="form-control"
                            name="AUTH_REMARKS"
                            value={formData.AUTH_REMARKS || ""}
                            onChange={handleChange}
                          />
                          <div className="char-counter">
                            {getByteLength(formData.AUTH_REMARKS || "")} / {MAX_AUTH_REMARKS_BYTES}
                          </div>
                        </div>
                      </div>
                    </div>

                    {hasGpAttdInfo && (
                      <div className="row">
                        <div className="col-12">
                          <div className="form-group mb-3">
                            <label className="form-label">{gpAttdData.keyRt}:</label>
                            <span className="ms-2">{gpAttdData.valRt}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Authorize / Reject: only in the /349 action view */}
              <div className="modal-footer">
                {isPostRemarksView ? (
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={handleCloseTask}
                    disabled={!formData.POST_REMARKS?.trim()}
                  >
                    <i className="ti ti-checks me-1" />
                    Mark as Read
                  </button>
                ) : (
                  <SDLAuthorizationActionButtons
                    onAuthorize={handleAuthorize}
                    onReject={handleReject}
                  />
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </>
  );
};

export default OutdoorDutyAuthorizationModal;