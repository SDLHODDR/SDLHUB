import { useState } from "react";
import Badge from "../../../../../shared/components/Badge";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { decideEppTask } from "../../../services/eppTaskService";
import { allocOrderIssue } from "../../../services/eppAllocOrderService";
import EppModal from "../../../components/common/EppModal";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

const TASK_STATUS = { O: ["Pending Issue", "bg-warning"], C: ["Closed", "bg-success"], X: ["Rejected", "bg-danger"] };

/*
 * Bar on top of an allocation order opened from its "item_issue" task: what it is, who sent it, and (for whoever may
 * issue it) Close Order (closes it with what is issued so far) and Reject (back to New; only before anything is
 * issued). The order is issued with Confirm Issue below, not here. onChanged(res) gets the save's response data.
 */
const AloTaskBar = ({ task, order, canIssue, hasIssues, onChanged }) => {
  const [popup, setPopup] = useState(null); // { kind: close | reject, remarks, error }
  const [busy, setBusy] = useState(false);
  const status = TASK_STATUS[task.status] || [task.status, "bg-secondary"];

  const submit = async () => {
    const remarks = popup.remarks.trim();
    if (!remarks) {
      setPopup((p) => ({
        ...p,
        error: popup.kind === "close" ? "Please enter why it is closed." : "Please enter the reason for rejecting.",
      }));
      return;
    }
    setBusy(true);
    try {
      if (popup.kind === "close") {
        const res = await allocOrderIssue("close", order.id, task.id, { remarks });
        const data = ok(res, "Unable to close the order.");
        notifySuccess(res.message);
        setPopup(null);
        onChanged(data);
      } else {
        const res = await decideEppTask(task.id, "X", remarks);
        const next = ok(res, "Unable to reject.");
        notifySuccess(res.message || "Rejected.");
        setPopup(null);
        onChanged({ task: next, reload: true });
      }
    } catch (error) {
      const fe = fieldErrors(error);
      if (fe.remarks) setPopup((p) => p && { ...p, error: fe.remarks });
      else handleError(error, { context: "Allocation Order", fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="epp-vnd-approval">
        <div>
          <div>
            <b>{task.description || task.tranCode}</b> <Badge text={status[0]} className={`${status[1]} ms-1`} />
          </div>
          <div className="text-muted small mt-1">
            Sent by <b>{task.createdByName || task.createdBy || "-"}</b>
            {task.createdOn && <> on {task.createdOn}</>}
            {task.status !== "O" && task.authByName && (
              <>
                {" "}
                · {task.status === "X" ? "Rejected" : "Closed"} by <b>{task.authByName}</b>
                {task.authOn && <> on {task.authOn}</>}
              </>
            )}
            {task.remarks && <> · Remarks: {task.remarks}</>}
          </div>
        </div>
        {canIssue ? (
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-warning"
              disabled={busy}
              onClick={() => setPopup({ kind: "close", remarks: "", error: "" })}
            >
              <i className="ti ti-circle-check me-1" />
              Close Order
            </button>
            {!hasIssues && (
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => setPopup({ kind: "reject", remarks: "", error: "" })}
              >
                <i className="ti ti-circle-x me-1" />
                Reject
              </button>
            )}
          </div>
        ) : (
          task.status === "O" && <span className="text-muted small">You can't issue this order.</span>
        )}
      </div>

      {popup && (
        <EppModal
          title={popup.kind === "close" ? "Close Order" : "Reject"}
          subtitle={`Allocation Order ${order.id}`}
          busy={busy}
          onClose={() => !busy && setPopup(null)}
          onSubmit={submit}
          footer={
            <>
              <SaveButton
                type="submit"
                onClick={undefined}
                isSubmitting={busy}
                className={popup.kind === "close" ? "" : "btn-danger"}
              >
                {popup.kind === "close" ? "Close Order" : "Reject"}
              </SaveButton>
              <CancelButton onClick={() => setPopup(null)} disabled={busy} />
            </>
          }
        >
          <p className="small text-muted">
            {popup.kind === "close"
              ? "The order closes with what is issued so far; lots allocated but not issued are dropped, and the task is closed."
              : "The order goes back to New for its maker to change; lots allocated to it are dropped."}
          </p>
          <label className="form-label" htmlFor="epp-alo-popup">
            {popup.kind === "close" ? "Reason for closing" : "Reason for rejecting"}
            <span className="text-danger ms-1">*</span>
          </label>
          <textarea
            id="epp-alo-popup"
            className={`form-control${popup.error ? " is-invalid" : ""}`}
            style={{ height: "auto", minHeight: 90 }}
            rows={3}
            maxLength={200}
            value={popup.remarks}
            onChange={(event) => setPopup((p) => ({ ...p, remarks: event.target.value, error: "" }))}
            disabled={busy}
            autoFocus
          />
          {popup.error && <div className="invalid-feedback d-block">{popup.error}</div>}
        </EppModal>
      )}
    </>
  );
};

export default AloTaskBar;
