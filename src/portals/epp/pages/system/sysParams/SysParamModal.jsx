import { useState } from "react";
import SDLInput from "../../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { saveSysParam } from "../../../services/eppSysParamService";
import EppModal from "../../../components/common/EppModal";

const KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;
const clean = (text) => text.trim().replace(/\s+/g, " ");

/*
 * Add / edit popup for one system parameter. `param` is the row being changed, or null to
 * add. The key is set only when adding (the code reads the parameter by it). Empty site =
 * every site. onSaved(pageData) gets the reloaded list from the server.
 */
const SysParamModal = ({ param, sites, statuses, sizes, onClose, onSaved }) => {
  const isNew = !param;
  const [form, setForm] = useState(() => ({
    key: param?.key || "",
    description: param?.description || "",
    value: param?.value || "",
    site: param?.site || "",
    status: param?.status || "A",
  }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleSave = async () => {
    if (saving) return;
    const key = form.key.trim();
    const next = {
      key: !isNew
        ? ""
        : !key
          ? "Please enter the key."
          : !KEY_PATTERN.test(key)
            ? "Key can have only letters, digits and _, starting with a letter."
            : "",
      description: clean(form.description) ? "" : "Please enter the description.",
      value: clean(form.value) ? "" : "Please enter the value.",
      status: form.status ? "" : "Please select the status.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setSaving(true);
    try {
      const res = await saveSysParam({ rid: param?.rid, ...form, key });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved successfully.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save system parameter", fallback: "Unable to save." });
      setSaving(false);
    }
  };

  return (
    <EppModal
      title={isNew ? "Add Parameter" : "Edit Parameter"}
      subtitle={isNew ? undefined : param.key}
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
      <div className="row g-3">
        <div className="col-md-5">
          <SDLInput
            id="epp-sysp-key"
            label="Key"
            required={isNew}
            value={form.key}
            onChange={(event) => setField("key", event.target.value.replace(/\s/g, ""))}
            maxLength={sizes.key}
            error={errors.key}
            disabled={!isNew || saving}
            autoComplete="off"
            autoFocus={isNew}
            className="epp-sysp-mono"
          />
          <div className="epp-sysp-hint">
            {isNew
              ? "Spelt exactly as the program reads it (case matters)."
              : "The key can't be changed: the program reads the parameter by it."}
          </div>
        </div>
        <div className="col-md-7">
          <SDLInput
            id="epp-sysp-desc"
            label="Description"
            required
            value={form.description}
            onChange={(event) => setField("description", event.target.value)}
            maxLength={sizes.description}
            error={errors.description}
            disabled={saving}
            autoComplete="off"
            autoFocus={!isNew}
          />
        </div>

        <div className="col-12">
          <label className="form-label" htmlFor="epp-sysp-value">
            Value<span className="text-danger ms-1">*</span>
          </label>
          <textarea
            id="epp-sysp-value"
            className={`form-control epp-sysp-value epp-sysp-mono${errors.value ? " is-invalid" : ""}`}
            rows={3}
            maxLength={sizes.value}
            value={form.value}
            onChange={(event) => setField("value", event.target.value)}
            onKeyDown={(event) => {
              // Enter saves (the value is one line); Shift+Enter is ignored too.
              if (event.key === "Enter") {
                event.preventDefault();
                handleSave();
              }
            }}
            disabled={saving}
          />
          <div className="epp-sysp-hint d-flex justify-content-between">
            <span>For a list, separate the values with commas.</span>
            <span>{sizes.value - form.value.length} characters left</span>
          </div>
          {errors.value && <div className="invalid-feedback d-block">{errors.value}</div>}
        </div>

        <div className="col-md-6">
          <label className="form-label">Site</label>
          <SDLReactSelect
            value={form.site}
            options={sites}
            onChange={(next) => setField("site", next || "")}
            placeholder="All sites"
            isDisabled={saving}
            hasError={Boolean(errors.site)}
          />
          <div className="epp-sysp-hint">Leave empty to apply to every site.</div>
          {errors.site && <div className="invalid-feedback d-block">{errors.site}</div>}
        </div>
        <div className="col-md-6">
          <label className="form-label">
            Status<span className="text-danger ms-1">*</span>
          </label>
          <SDLReactSelect
            value={form.status}
            options={statuses}
            onChange={(next) => setField("status", next || "")}
            isClearable={false}
            isDisabled={saving}
            hasError={Boolean(errors.status)}
          />
          {errors.status && <div className="invalid-feedback d-block">{errors.status}</div>}
        </div>
      </div>
    </EppModal>
  );
};

export default SysParamModal;
