import { useEffect, useState } from "react";
import ModalPortal from "../../../shared/components/ModalPortal";
import Badge from "../../../shared/components/Badge";
import { viewGPDetails } from "../services/outdoorDutyService";
import OutdoorDutyAttachments from "./OutdoorDutyAttachments";
import { sanitizeHtml } from "../../../shared/utils/safeHtml";
import { handleError } from "../../../shared/services/errorHandler";

/*
 * One step of the request's progress. state: done (green), wait (amber, pending),
 * bad (red, rejected), off (grey, not reached / cancelled).
 */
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

const Quote = ({ children }) => <div className="od-quote">{children}</div>;

/*
 * Outdoor Duty list > View: read-only details of the employee's own request,
 * including the Post Meeting Remarks and attachment (as the old ePortal "View").
 * Mounted only while open (OutdoorDuty.jsx).
 */
const OutdoorDutyViewModal = ({ requestId, onClose }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    viewGPDetails(requestId)
      .then((res) => {
        if (!active) return;
        if (res?.status) setData(res.data || {});
        else setError(res?.message || "Unable to load the outdoor duty request.");
      })
      .catch((err) => {
        if (!active) return;
        handleError(err, { context: "View outdoor duty", notify: false });
        setError(err?.message || "Unable to load the outdoor duty request.");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [requestId]);

  return (
    <ModalPortal>
      <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <div>
                <h4 className="modal-title mb-0">Outdoor Duty Details</h4>
                {data?.gpass_date && (
                  <div className="od-view-subtitle">
                    {data.employee_name ? `${data.employee_name} · ` : ""}
                    {data.gpass_date}
                  </div>
                )}
              </div>
              <button type="button" className="close" onClick={onClose}>
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="modal-body od-view">
              {loading && <div className="text-muted">Loading...</div>}
              {!loading && error && <div className="text-danger">{error}</div>}

              {!loading && !error && data && (() => {
                const status = data.status;
                const decided = status === "A" || status === "R";
                const decisionState = status === "A" ? "done" : status === "R" ? "bad" : status === "T" ? "wait" : "off";
                const decisionTitle = {
                  A: "Authorized", R: "Rejected", T: "Waiting for your manager", N: "Not sent for authorization", X: "Cancelled",
                }[status] || "Authorization";
                const postState = data.post_remarks ? "done" : status === "A" ? "wait" : "off";
                const reviewState = data.review_status === "read" ? "done" : data.review_status === "pending" ? "wait" : "off";
                return (
                  <>
                    <div className="od-summary">
                      <div className="od-summary-item">
                        <span className="od-summary-label"><i className="ti ti-calendar me-1" />Duty Date</span>
                        <span className="od-summary-value">{data.gpass_date || "-"}</span>
                      </div>
                      <div className="od-summary-item">
                        <span className="od-summary-label"><i className="ti ti-briefcase me-1" />Out Type</span>
                        <span className="od-summary-value">{data.out_type || "-"}</span>
                      </div>
                      <div className="od-summary-item">
                        <span className="od-summary-label"><i className="ti ti-progress-check me-1" />Status</span>
                        <span className="od-summary-value">
                          <Badge text={data.status_text} className={`badge-${data.status_color}`} />
                        </span>
                      </div>
                    </div>

                    <div className="od-view-section">Progress</div>
                    <ol className="od-steps">
                      <Step state="done" title="Request raised" meta={data.employee_name}>
                        {data.remarks ? <Quote>{data.remarks}</Quote> : <div className="text-muted small">No remarks</div>}
                      </Step>

                      <Step
                        state={decisionState}
                        title={decisionTitle}
                        meta={decided && data.auth_by ? `${data.auth_by}${data.auth_on ? ` · ${data.auth_on}` : ""}` : ""}
                        last={status !== "A" && !data.post_remarks}
                      >
                        {decided && data.auth_remarks && (
                          <Quote>
                            <span className="od-quote-label">{status === "R" ? "Reason" : "Remarks"}</span>
                            {data.auth_remarks}
                          </Quote>
                        )}
                      </Step>

                      {(status === "A" || data.post_remarks) && (
                        <Step state={postState} title="Post Meeting Remarks" meta={data.post_remarks ? "Submitted" : ""}>
                          {data.post_remarks ? (
                            <div
                              className="od-view-html"
                              dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.post_remarks) }}
                            />
                          ) : (
                            <div className="text-muted small">Not submitted yet. Add them from the Outdoor Duty list.</div>
                          )}
                          <OutdoorDutyAttachments requestId={requestId} value={data.post_remarks_doc} />
                        </Step>
                      )}

                      {(status === "A" || data.post_remarks) && (
                        <Step
                          state={reviewState}
                          title={reviewState === "done" ? "Read by manager" : "Manager review"}
                          meta={reviewState === "done" ? `${data.read_by || ""}${data.read_on ? ` · ${data.read_on}` : ""}` : ""}
                          last
                        >
                          {reviewState === "wait" && <div className="text-muted small">Your manager has not read the remarks yet.</div>}
                          {reviewState === "off" && (
                            <div className="text-muted small">Sent to your manager once the remarks are submitted.</div>
                          )}
                        </Step>
                      )}
                    </ol>
                  </>
                );
              })()}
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

export default OutdoorDutyViewModal;
