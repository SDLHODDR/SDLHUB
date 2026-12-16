import { useState } from "react";
import Badge from "../../../../shared/components/Badge";
import SDLAuthorizationActionButtons from "../../../../shared/components/buttons/SDLAuthorizationActionButtons";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { decideEppTask } from "../../services/eppTaskService";
import EppModal from "../../components/common/EppModal";

const TASK_STATUS = {
  O: ["Awaiting Authorization", "bg-warning"],
  C: ["Authorized", "bg-success"],
  X: ["Rejected", "bg-danger"],
};

/*
 * Approval bar on top of a screen opened from an EPP task: what is to be authorized, who sent
 * it, and Authorize / Reject (reject asks for the reason) when this user may decide.
 * onDecided(task) gets the task reloaded.
 * getExtra(): what the screen also asks for when authorizing, sent as "extra"; null when it isn't filled in (nothing is sent).
 * closeOnly: the task is only closed (Close Task, no reject), e.g. the employee task.
 */
const EppTaskApproval = ({ task, onDecided, getExtra, closeOnly = false }) => {
  const [busy, setBusy] = useState(false);
  const [reject, setReject] = useState(null); // { remarks, error } while the reject popup is open
  const status =
    closeOnly && task.status !== "X"
      ? [task.status === "O" ? "Open" : "Closed", task.status === "O" ? "bg-warning" : "bg-success"]
      : TASK_STATUS[task.status] || [task.status, "bg-secondary"];

  const decide = async (decision, remarks = "", extra = undefined) => {
    setBusy(true);
    try {
      const res = await decideEppTask(task.id, decision, remarks, extra);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save the decision."), { data: res });
      notifySuccess(res.message || "Saved.");
      setReject(null);
      onDecided(res.data);
    } catch (error) {
      if (error?.data?.errors?.remarks) setReject((prev) => prev && { ...prev, error: error.data.errors.remarks });
      else handleError(error, { context: "Decide task", fallback: "Unable to save the decision." });
    } finally {
      setBusy(false);
    }
  };

  const handleAuthorize = async () => {
    if (busy) return;
    const extra = getExtra?.();
    if (extra === null) return;
    const ok = await confirmAction(closeOnly ? "Close task?" : "Authorize?", task.description || task.tranCode, {
      confirmButtonClass: "dreampos-btn-primary",
    });
    if (ok) decide("C", "", extra);
  };

  const handleReject = () => {
    const remarks = reject.remarks.trim();
    if (!remarks) {
      setReject((prev) => ({ ...prev, error: "Please enter the reason for rejecting." }));
      return;
    }
    decide("X", remarks);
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
                · {task.status === "C" ? (closeOnly ? "Closed" : "Authorized") : "Rejected"} by <b>{task.authByName}</b>
                {task.authOn && <> on {task.authOn}</>}
              </>
            )}
            {task.remarks && <> · Remarks: {task.remarks}</>}
          </div>
        </div>
        {task.canDecide && closeOnly ? (
          <button type="button" className="btn btn-warning" onClick={handleAuthorize} disabled={busy}>
            <i className="ti ti-circle-check me-1" />
            Close Task
          </button>
        ) : task.canDecide ? (
          <SDLAuthorizationActionButtons
            onAuthorize={handleAuthorize}
            onReject={() => setReject({ remarks: "", error: "" })}
            loading={busy}
          />
        ) : (
          task.status === "O" && (
            <span className="text-muted small">You can't {closeOnly ? "close" : "authorize"} this task.</span>
          )
        )}
      </div>

      {reject && (
        <EppModal
          title="Reject"
          subtitle={task.description || task.tranCode}
          busy={busy}
          onClose={() => !busy && setReject(null)}
          onSubmit={handleReject}
          footer={
            <>
              <SaveButton type="submit" onClick={undefined} isSubmitting={busy} className="btn-danger">
                Reject
              </SaveButton>
              <CancelButton onClick={() => setReject(null)} disabled={busy} />
            </>
          }
        >
          <label className="form-label" htmlFor="epp-task-reject">
            Reason for rejecting<span className="text-danger ms-1">*</span>
          </label>
          <textarea
            id="epp-task-reject"
            className={`form-control${reject.error ? " is-invalid" : ""}`}
            style={{ height: "auto", minHeight: 90 }}
            rows={3}
            maxLength={200}
            value={reject.remarks}
            onChange={(event) => setReject({ remarks: event.target.value, error: "" })}
            disabled={busy}
            autoFocus
          />
          {reject.error && <div className="invalid-feedback d-block">{reject.error}</div>}
        </EppModal>
      )}
    </>
  );
};

export default EppTaskApproval;
