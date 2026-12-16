import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import EppModal from "../../../components/common/EppModal";
import { saveNpdComment } from "../../../services/eppNpdService";
import { FieldError, FieldLabel } from "../../attendance/AttendanceFields";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

/* NPD Viewer: adds a comment on a progress entry, with its earlier comments below. */
const NpdCommentModal = ({ activity, log, maxLength, onSaved, onClose }) => {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!text.trim()) {
      setError("Please enter the comment.");
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    try {
      const res = await saveNpdComment(log.id, text.trim());
      const saved = ok(res, "Unable to save the comment.");
      notifySuccess(res.message);
      onSaved(saved.record);
    } catch (err) {
      const fe = fieldErrors(err);
      if (fe.text) setError(fe.text);
      else handleError(err, { context: "NPD comment", fallback: "Unable to save the comment." });
      setSaving(false);
    }
  };

  return (
    <EppModal
      title="Comment"
      subtitle={activity.label}
      size="lg"
      busy={saving}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <div className="mb-3">
        <span className="text-muted small">
          {log.on} by {log.by}, {log.percent}% complete
        </span>
        <div className="epp-npd-descr">{log.remarks}</div>
      </div>
      <FieldLabel label="Comment" required htmlFor="npd-comment" />
      <textarea
        id="npd-comment"
        className={`form-control${error ? " is-invalid" : ""}`}
        rows={4}
        style={{ height: "auto" }}
        maxLength={maxLength}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError("");
        }}
        disabled={saving}
        autoFocus
      />
      <FieldError error={error} />
      {log.comments.length > 0 && (
        <div className="mt-3">
          <h6 className="mb-2">Earlier Comments ({log.comments.length})</h6>
          {log.comments.map((c) => (
            <div className="epp-npd-comment ms-0" key={c.id}>
              <span className="epp-npd-descr">{c.text}</span>
              <div className="text-muted small">
                {c.by}, {c.on}
              </div>
            </div>
          ))}
        </div>
      )}
    </EppModal>
  );
};

export default NpdCommentModal;
