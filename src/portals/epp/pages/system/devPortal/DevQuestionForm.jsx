import { useState } from "react";
import SDLInput from "../../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess, notifyWarning } from "../../../../../shared/services/alertService";
import { saveDevPortalQuestion } from "../../../services/eppDevPortalService";
import EppFilePicker from "../../../components/common/EppFilePicker";

const EMPTY = { type: "", title: "", description: "", documents: [] };

/*
 * Question tab, new point (old "Question" form): type, title, description and documents.
 * onSaved(point) after saving.
 */
const DevQuestionForm = ({ options, onSaved }) => {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {
      type: form.type ? "" : "Please select the type.",
      title: form.title.trim() ? "" : "Please enter the title.",
      description: form.description.trim() ? "" : "Please enter the description.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setSaving(true);
    try {
      const res = await saveDevPortalQuestion(form);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved successfully.");
      setForm(EMPTY);
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save development point", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const descLeft = options.descMax - form.description.length;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      <div className="row g-3">
        <div className="col-lg-3 col-md-4">
          <label className="form-label">
            Type<span className="text-danger ms-1">*</span>
          </label>
          <SDLReactSelect
            value={form.type}
            options={options.types}
            onChange={(value) => setField("type", value || "")}
            placeholder="Please Select"
            hasError={Boolean(errors.type)}
            isDisabled={saving}
          />
          {errors.type && <div className="invalid-feedback d-block">{errors.type}</div>}
        </div>
        <div className="col-lg-7 col-md-8">
          <SDLInput
            id="epp-dev-title"
            label="Title"
            required
            value={form.title}
            maxLength={options.titleMax}
            onChange={(event) => setField("title", event.target.value)}
            error={errors.title}
            disabled={saving}
            autoComplete="off"
          />
        </div>
        <div className="col-lg-10">
          <label className="form-label" htmlFor="epp-dev-desc">
            Description<span className="text-danger ms-1">*</span>
          </label>
          <textarea
            id="epp-dev-desc"
            className={`form-control epp-dev-textarea${errors.description ? " is-invalid" : ""}`}
            rows={4}
            maxLength={options.descMax}
            value={form.description}
            onChange={(event) => setField("description", event.target.value)}
            disabled={saving}
          />
          <div className="epp-dev-count">{descLeft} characters left</div>
          {errors.description && <div className="invalid-feedback d-block">{errors.description}</div>}
        </div>
        <div className="col-lg-10">
          <EppFilePicker
            label="Document"
            files={form.documents}
            onChange={(files) => setField("documents", files)}
            max={options.docMaxFiles}
            error={errors.documents}
            onReject={(message) => notifyWarning(message)}
            disabled={saving}
          />
        </div>
      </div>
      <div className="d-flex justify-content-center gap-2 mt-4">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
        <CancelButton
          onClick={() => {
            setForm(EMPTY);
            setErrors({});
          }}
          disabled={saving}
        />
      </div>
    </form>
  );
};

export default DevQuestionForm;
