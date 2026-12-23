import { useEffect, useState } from "react";
import ModalPortal from "../../../shared/components/ModalPortal";
import Badge from "../../../shared/components/Badge";
import { sanitizeHtml } from "../../../shared/utils/safeHtml";
import { handleError } from "../../../shared/services/errorHandler";
import { toDMYDate, isoToDate } from "../../../shared/utils/formatUtils";
import { getOutdoorDutyReportDetail } from "../services/outdoorDutyService";
import OutdoorDutyAttachments from "./OutdoorDutyAttachments";

/* One step of the flow. state: done (green), wait (amber), bad (red), off (grey). */
const STEP_ICON = { done: "ti ti-check", wait: "ti ti-clock", bad: "ti ti-x", off: "ti ti-minus" };
const Step = ({ state = "off", title, meta, children, last = false }) => (
  <li className={`od-step is-${state}${last ? " is-last" : ""}`}>
    <span className="od-step-dot" aria-hidden="true">
      <i className={STEP_ICON[state]} />
    </span>
    <div className="od-step-body">
      <div className="od-step-head">
        <span className="od-step-title">{title}</span>
        {meta && <span className="od-step-meta">{meta}</span>}
      </div>
      {children}
    </div>
  </li>
);

const Quote = ({ label, children }) => (
  <div className="od-quote">
    {label && <span className="od-quote-label">{label}</span>}
    {children}
  </div>
);

const DECISION = {
  A: ["done", "Approved"],
  R: ["bad", "Rejected"],
  T: ["wait", "Waiting for approval"],
  N: ["off", "Not sent for approval"],
  X: ["off", "Cancelled"],
  C: ["off", "Closed"],
};

/*
 * Reports > Outdoor Duty Report > a row: the whole outdoor duty, read-only, for the
 * manager: purpose, decision, post meeting remarks with attachments, whether the
 * approver read them, and every task of the flow with its remarks.
 * Mounted only while open (OutdoorDutyReport.jsx).
 */
const OutdoorDutyReportModal = ({ requestId, onClose }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getOutdoorDutyReportDetail(requestId)
      .then((res) => {
        if (!active) return;
        if (res?.status) setData(res.data || {});
        else setError(res?.message || "Unable to load the outdoor duty.");
      })
      .catch((err) => {
        if (!active) return;
        handleError(err, { context: "Outdoor duty report details", notify: false });
        setError(err?.response?.data?.message || err?.message || "Unable to load the outdoor duty.");
      });
    return () => {
      active = false;
    };
  }, [requestId]);

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const renderBody = () => {
    const [decisionState, decisionTitle] = DECISION[data.status] || ["off", data.statusText || "Approval"];
    const decided = data.status === "A" || data.status === "R";
    const askedRemarks = data.postState !== "none";
    const postState = data.postState === "submitted" ? "done" : data.postState === "due" ? "bad" : askedRemarks ? "wait" : "off";
    const reviewState = data.reviewState === "read" ? "done" : data.reviewState === "pending" ? "wait" : "off";
    const showRemarks = askedRemarks || data.postHtml;

    return (
      <>
        <div className="od-summary">
          <div className="od-summary-item">
            <span className="od-summary-label">
              <i className="ti ti-calendar me-1" />
              Duty Date
            </span>
            <span className="od-summary-value">{toDMYDate(isoToDate(data.date)) || "-"}</span>
          </div>
          <div className="od-summary-item">
            <span className="od-summary-label">
              <i className="ti ti-briefcase me-1" />
              Out Type
            </span>
            <span className="od-summary-value">{data.outTypeText || "-"}</span>
          </div>
          <div className="od-summary-item">
            <span className="od-summary-label">
              <i className="ti ti-progress-check me-1" />
              Status
            </span>
            <span className="od-summary-value">
              <Badge text={data.statusText} className={`badge-${data.statusColor}`} />
            </span>
          </div>
        </div>

        <div className="od-view-section">Progress</div>
        <ol className="od-steps">
          <Step
            state="done"
            title="Request raised"
            meta={`${data.empName || ""}${data.createdOn ? ` · ${data.createdOn}` : ""}`}
          >
            {data.enteredBy && <div className="text-muted small mb-1">Entered by {data.enteredBy}</div>}
            {data.purpose ? <Quote label="Purpose">{data.purpose}</Quote> : <div className="text-muted small">No purpose given</div>}
          </Step>

          <Step
            state={decisionState}
            title={decisionTitle}
            meta={decided && data.authBy ? `${data.authBy}${data.authOn ? ` · ${data.authOn}` : ""}` : ""}
            last={!showRemarks}
          >
            {decided && data.authRemarks && <Quote label={data.status === "R" ? "Reason" : "Remarks"}>{data.authRemarks}</Quote>}
          </Step>

          {showRemarks && (
            <Step
              state={postState}
              title="Post Meeting Remarks"
              meta={data.postState === "submitted" ? "Submitted" : data.postState === "due" ? "Not submitted" : ""}
            >
              {data.postHtml ? (
                <div className="od-view-html" dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.postHtml) }} />
              ) : (
                <div className="text-muted small">
                  {data.postState === "due" ? "The employee has not submitted the remarks yet." : "Asked for after the duty date."}
                </div>
              )}
              <OutdoorDutyAttachments requestId={data.id} value={data.postDocs} />
            </Step>
          )}

          {showRemarks && (
            <Step
              state={reviewState}
              title={reviewState === "done" ? "Read by manager" : "Manager review"}
              meta={reviewState === "done" ? data.readOn : ""}
              last
            >
              {reviewState === "wait" && <div className="text-muted small">The remarks have not been read yet.</div>}
              {reviewState === "off" && <div className="text-muted small">Sent to the approver once the remarks are submitted.</div>}
            </Step>
          )}
        </ol>

        {data.history?.length > 0 && (
          <>
            <div className="od-view-section">Task history</div>
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 od-report-history">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Created</th>
                    <th>With</th>
                    <th>Done</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {data.history.map((h, index) => (
                    <tr key={`${h.taskId}-${index}`}>
                      <td className="text-nowrap">{h.task}</td>
                      <td className="text-nowrap">{h.createdOn || "-"}</td>
                      <td>{h.pendingWith || "-"}</td>
                      <td className="text-nowrap">
                        {h.open ? (
                          <Badge text="Open" className="badge-warning" />
                        ) : (
                          <>
                            {h.doneOn || "-"}
                            {h.doneBy && <div className="text-muted small">{h.doneBy}</div>}
                          </>
                        )}
                      </td>
                      <td className="od-report-history-remarks">{h.remarks || <span className="text-muted">-</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </>
    );
  };

  return (
    <ModalPortal>
      <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <div>
                <h4 className="modal-title mb-0">Outdoor Duty Details</h4>
                {data?.date && (
                  <div className="od-view-subtitle">
                    {data.empName ? `${data.empName} · ` : ""}
                    {toDMYDate(isoToDate(data.date))}
                  </div>
                )}
              </div>
              <button type="button" className="close" onClick={onClose} aria-label="Close">
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="modal-body od-view">
              {!data && !error && <div className="text-muted">Loading...</div>}
              {error && <div className="text-danger">{error}</div>}
              {data && !error && renderBody()}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default OutdoorDutyReportModal;
