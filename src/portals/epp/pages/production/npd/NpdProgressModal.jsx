import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import EppModal from "../../../components/common/EppModal";
import EppFilePicker from "../../../components/common/EppFilePicker";
import { saveNpdProgress } from "../../../services/eppNpdService";
import { FieldError, FieldLabel } from "../../attendance/AttendanceFields";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

const baseName = (file) => file.name.replace(/\.[^.]+$/, "");

/* An activity owner's progress entry: remark, % complete and documents, each with a description. */
const NpdProgressModal = ({ npdId, activity, onSaved, onClose }) => {
  const [remarks, setRemarks] = useState("");
  const [percent, setPercent] = useState("");
  const [docs, setDocs] = useState([]); // [{ file, name }]
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const e = {};
    if (!remarks.trim()) e.remarks = "Please enter the remark.";
    if (!/^\d{1,3}$/.test(percent.trim()) || Number(percent) > 100)
      e.percent = "Please enter a whole number from 0 to 100.";
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    try {
      const res = await saveNpdProgress(
        {
          id: npdId,
          activityId: activity.id,
          remarks: remarks.trim(),
          percent: percent.trim(),
          names: docs.map((d) => d.name.trim()),
        },
        docs.map((d) => d.file),
      );
      const saved = ok(res, "Unable to save the progress.");
      notifySuccess(res.message);
      onSaved(saved.record, activity.id);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "NPD progress", fallback: "Unable to save the progress." });
      setSaving(false);
    }
  };

  return (
    <EppModal
      title="Add Progress"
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
      <div className="row g-3">
        <div className="col-md-9">
          <FieldLabel label="Remark" required htmlFor="npd-log-remarks" />
          <textarea
            id="npd-log-remarks"
            className={`form-control${errors.remarks ? " is-invalid" : ""}`}
            rows={3}
            style={{ height: "auto" }}
            maxLength={300}
            value={remarks}
            onChange={(event) => {
              setRemarks(event.target.value);
              setErrors((p) => ({ ...p, remarks: "" }));
            }}
            disabled={saving}
          />
          <FieldError error={errors.remarks} />
        </div>
        <div className="col-md-3">
          <FieldLabel label="% Complete" required htmlFor="npd-log-percent" />
          <input
            id="npd-log-percent"
            type="text"
            inputMode="numeric"
            className={`form-control text-end${errors.percent ? " is-invalid" : ""}`}
            maxLength={3}
            value={percent}
            onChange={(event) => {
              setPercent(event.target.value.replace(/\D/g, ""));
              setErrors((p) => ({ ...p, percent: "" }));
            }}
            disabled={saving}
            autoComplete="off"
          />
          <FieldError error={errors.percent} />
          {activity.logs.length > 0 && <div className="text-muted small mt-1">Now at {activity.percent}%</div>}
        </div>
        <div className="col-12">
          <EppFilePicker
            files={docs.map((d) => d.file)}
            onChange={(files) => {
              setDocs((p) => files.map((file) => p.find((d) => d.file === file) || { file, name: baseName(file) }));
              setErrors((p) => ({ ...p, files: "" }));
            }}
            maxTotalBytes={7 * 1024 * 1024}
            error={errors.files}
            onReject={notifyError}
            disabled={saving}
          />
        </div>
        {docs.map((d, i) => (
          <div className="col-md-6" key={`${d.file.name}-${d.file.size}-${d.file.lastModified}-${i}`}>
            <FieldLabel label={`Description of ${d.file.name}`} htmlFor={`npd-log-doc-${i}`} />
            <input
              id={`npd-log-doc-${i}`}
              type="text"
              className="form-control"
              maxLength={300}
              value={d.name}
              onChange={(event) => {
                const name = event.target.value;
                setDocs((p) => p.map((x, j) => (j === i ? { ...x, name } : x)));
              }}
              disabled={saving}
              autoComplete="off"
            />
          </div>
        ))}
      </div>
    </EppModal>
  );
};

export default NpdProgressModal;
