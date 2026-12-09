import { useEffect, useState } from "react";
import ModalPortal from "../../../shared/components/ModalPortal";
import Badge from "../../../shared/components/Badge";
import { viewGPDetails } from "../services/outdoorDutyService";
import { DOC_FOLDERS, downloadUrl } from "../../../shared/config/documentPaths";
import { sanitizeHtml } from "../../../shared/utils/safeHtml";
import { handleError } from "../../../shared/services/errorHandler";

const Row = ({ label, children }) => (
  <div className="od-view-row">
    <div className="od-view-label">{label}</div>
    <div className="od-view-value">{children}</div>
  </div>
);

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

  const docName = data?.post_remarks_doc ? String(data.post_remarks_doc).split("/").pop() : "";
  const docUrl = docName ? downloadUrl(`${DOC_FOLDERS.GATEPASS}/${docName}`) : "";

  return (
    <ModalPortal>
      <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">
                Outdoor Duty Details
                {data?.gpass_date && <span className="text-danger ms-2">({data.gpass_date})</span>}
              </h4>
              <button type="button" className="close" onClick={onClose}>
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="modal-body od-view">
              {loading && <div className="text-muted">Loading...</div>}
              {!loading && error && <div className="text-danger">{error}</div>}

              {!loading && !error && data && (
                <>
                  <Row label="Out Type">{data.out_type || "-"}</Row>
                  <Row label="Status">
                    <Badge text={data.status_text} className={`badge-${data.status_color}`} />
                  </Row>
                  <Row label="Remarks">{data.remarks || "-"}</Row>

                  <div className="od-view-section">Post Meeting Remarks</div>
                  {data.post_remarks ? (
                    <div
                      className="od-view-html"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.post_remarks) }}
                    />
                  ) : (
                    <div className="text-muted">Not submitted yet.</div>
                  )}
                  {docUrl && (
                    <div className="mt-2">
                      <i className="ti ti-paperclip me-1 text-muted" />
                      <span className="text-muted me-2">{docName}</span>
                      <a href={docUrl} target="_blank" rel="noopener noreferrer">
                        <i className="ti ti-eye me-1" />
                        View
                      </a>
                    </div>
                  )}
                  {data.post_remarks && (
                    <div className="mt-2">
                      <Row label="Manager Review">
                        {data.review_status === "read" ? (
                          <span className="text-success">
                            <i className="ti ti-checks me-1" />
                            Read{data.read_by ? ` by ${data.read_by}` : ""}
                            {data.read_on && <span className="text-muted ms-1">on {data.read_on}</span>}
                          </span>
                        ) : data.review_status === "pending" ? (
                          <span className="text-info">Not read yet</span>
                        ) : (
                          <span className="text-muted">Sent for review once the request is approved</span>
                        )}
                      </Row>
                    </div>
                  )}

                  {(data.auth_by || data.auth_remarks) && (
                    <>
                      <div className="od-view-section">Authorization</div>
                      {data.auth_by && (
                        <Row label={data.status === "R" ? "Rejected By" : "Authorized By"}>
                          {data.auth_by}
                          {data.auth_on && <span className="text-muted ms-2">on {data.auth_on}</span>}
                        </Row>
                      )}
                      {data.auth_remarks && <Row label="Auth Remarks">{data.auth_remarks}</Row>}
                    </>
                  )}
                </>
              )}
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
