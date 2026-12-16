import { useState } from "react";

const DEFAULT_MAX_BYTES = 200;
const byteLength = (text) => new TextEncoder().encode(text || "").length;

/*
 * Bulk approve / reject popup (Leaves Authorization): one remark, saved on every request
 * acted on. The Approve / Reject button is enabled once a remark is entered.
 * action: "A" (approve) | "R" (reject); count: requests that will be acted on;
 * skipped: selected requests left pending (approve only: a check stops the bulk approval);
 * closedCount: selected requests already decided earlier, whose open task is only closed;
 * noun: what is being approved ("leave request", "outdoor duty request").
 */
const BulkLeaveRemarkModal = ({
  action,
  count,
  skipped = 0,
  closedCount = 0,
  noun = "leave request",
  maxBytes = DEFAULT_MAX_BYTES, // length of the remark column(s) the request type saves to
  info, // text under the title; default: remark saved + employees emailed
  remarkRequired = true, // false: the remark is optional (e.g. authorizing tickets)
  items, // optional summary list of what is acted on: [{ key, title, subtitle }]
  verbs = { A: "Approve", R: "Reject" }, // button / title words
  busy,
  onSubmit,
  onClose,
}) => {
  const [remarks, setRemarks] = useState("");
  const isApprove = action === "A";
  const verb = isApprove ? verbs.A : verbs.R;
  const bytes = byteLength(remarks);

  const handleChange = (event) => {
    let value = event.target.value;
    while (byteLength(value) > maxBytes) value = Array.from(value).slice(0, -1).join("");
    setRemarks(value);
  };

  const canSubmit = (!remarkRequired || remarks.trim() !== "") && count > 0 && !busy;

  return (
    <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h4 className="modal-title">
              {verb} {count} {noun}
              {count === 1 ? "" : "s"}
            </h4>
            <button type="button" className="btn-close custom-btn-close p-0" onClick={onClose} disabled={busy} aria-label="Close">
              <i className="ti ti-x" />
            </button>
          </div>
          <div className="modal-body">
            <p className="mb-2">
              {info ||
                `This remark is saved on each ${isApprove ? "approved" : "rejected"} request, and each employee is informed by email.`}
            </p>
            {Array.isArray(items) && items.length > 0 && (
              <ul className="bulk-items list-unstyled mb-3">
                {items.map((item) => (
                  <li key={item.key}>
                    <span className="fw-semibold">{item.title}</span>
                    {item.subtitle && <small className="text-muted ms-2">{item.subtitle}</small>}
                  </li>
                ))}
              </ul>
            )}
            {isApprove && skipped > 0 && (
              <div className="alert alert-warning py-2 mb-2">
                {skipped} selected request{skipped === 1 ? "" : "s"} can&apos;t be approved in bulk and will stay pending. Open{" "}
                {skipped === 1 ? "it" : "them"} from the list to approve one by one.
              </div>
            )}
            {closedCount > 0 && (
              <div className="alert alert-info py-2 mb-2">
                {closedCount} selected request{closedCount === 1 ? " was" : "s were"} already approved or rejected earlier; only{" "}
                {closedCount === 1 ? "its task is" : "their tasks are"} closed, the request itself is not changed.
              </div>
            )}
            <label className="form-label">
              Remarks {remarkRequired ? <span className="text-danger">*</span> : <small className="text-muted">(optional)</small>}
            </label>
            <textarea
              className="form-control"
              rows={4}
              value={remarks}
              onChange={handleChange}
              placeholder={isApprove ? "e.g. Approved" : "Reason for rejection"}
              autoFocus
            />
            <div className="text-end small mt-1" style={{ color: bytes > maxBytes - 20 ? "red" : "#666" }}>
              {bytes} / {maxBytes}
            </div>
          </div>
          <div className="modal-footer gap-2">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className={`btn ${isApprove ? "btn-success" : "btn-danger"}`}
              onClick={() => onSubmit(remarks.trim())}
              disabled={!canSubmit}
              title={canSubmit || !remarkRequired ? undefined : "Enter a remark first"}
            >
              {busy ? "Processing..." : verb}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BulkLeaveRemarkModal;
