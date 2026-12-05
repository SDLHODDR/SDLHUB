import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess, notifyWarning } from "../../../../../shared/services/alertService";
import { addDevPortalLog } from "../../../services/eppDevPortalService";
import EppModal from "../../../components/common/EppModal";
import EppFilePicker from "../../../components/common/EppFilePicker";
import "./eppDevPortal.css";

/* "Add Log / Comments" popup: a description and documents. onSaved(point). */
const DevLogModal = ({ point, options, onClose, onSaved }) => {
  const [description, setDescription] = useState("");
  const [documents, setDocuments] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    if (!description.trim()) {
      setErrors({ description: "Please enter the description." });
      return;
    }
    setSaving(true);
    try {
      const res = await addDevPortalLog({ id: point.id, description, documents });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Log added.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Add development log", fallback: "Unable to save." });
      setSaving(false);
    }
  };

  return (
    <EppModal
      title="Add Log / Comments"
      subtitle={`#${point.id} - ${point.title}`}
      size="lg"
      busy={saving}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <label className="form-label" htmlFor="epp-dev-log-desc">
        Description<span className="text-danger ms-1">*</span>
      </label>
      <textarea
        id="epp-dev-log-desc"
        className={`form-control epp-dev-textarea${errors.description ? " is-invalid" : ""}`}
        rows={4}
        maxLength={options.descMax}
        value={description}
        onChange={(event) => {
          setDescription(event.target.value);
          setErrors((prev) => ({ ...prev, description: "" }));
        }}
        disabled={saving}
        autoFocus
      />
      <div className="epp-dev-count">{options.descMax - description.length} characters left</div>
      {errors.description && <div className="invalid-feedback d-block">{errors.description}</div>}

      <div className="mt-3">
        <EppFilePicker
          label="Document"
          files={documents}
          onChange={(files) => {
            setDocuments(files);
            setErrors((prev) => ({ ...prev, documents: "" }));
          }}
          max={options.docMaxFiles}
          error={errors.documents}
          onReject={(message) => notifyWarning(message)}
          disabled={saving}
        />
      </div>
    </EppModal>
  );
};

export default DevLogModal;
