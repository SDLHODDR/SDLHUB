import { useState } from "react";
import SDLInput from "../../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { saveR4Target } from "../../../services/eppR4TargetService";
import EppModal from "../../../components/common/EppModal";

/** Digits only, with up to `scale` decimals after one point. */
const typedNumber = (text, scale) => {
  const [whole = "", ...rest] = text.replace(/[^\d.]/g, "").split(".");
  if (!scale || !rest.length) return whole;
  return `${whole}.${rest.join("").slice(0, scale)}`;
};

// Popup sections: which fields go where (fields the table lacks are skipped).
const SECTIONS = [
  { title: "Region", names: ["STATE_CODE", "DESCR", "MIS_FLAG", "SR_NO"] },
  { title: "Target", names: ["TGT_VAL", "OP_PENDING", "PRD_CODE", "MTH", "TGT", "PRIM_DAY", "DISP_CO"] },
];

/*
 * Add / edit popup for one regional target. `row` is the row being changed, or null to add.
 * onSaved(pageData) gets the reloaded list from the server.
 */
const R4TargetModal = ({ row, fields, states, onClose, onSaved }) => {
  const isNew = !row;
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.name, row?.values?.[f.name] ?? ""])),
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const byName = Object.fromEntries(fields.map((f) => [f.name, f]));

  // The row's own state stays selectable even if it is no longer active.
  const stateOptions =
    values.STATE_CODE && !states.some((s) => s.value === values.STATE_CODE)
      ? [...states, { value: values.STATE_CODE, label: `${values.STATE_CODE} (inactive)` }]
      : states;

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    fields.forEach((f) => {
      if (f.required && !String(values[f.name] ?? "").trim()) {
        next[f.name] = `Please ${f.type === "select" ? "select" : "enter"} the ${f.label.toLowerCase()}.`;
      }
    });
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = await saveR4Target({ id: row?.id, values });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved successfully.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save R4 target", fallback: "Unable to save." });
      setSaving(false);
    }
  };

  const renderField = (f) => {
    if (f.type === "select") {
      return (
        <>
          <label className="form-label">
            {f.label}
            {f.required && <span className="text-danger ms-1">*</span>}
          </label>
          <SDLReactSelect
            value={values[f.name]}
            options={stateOptions}
            onChange={(next) => setField(f.name, next || "")}
            isClearable={!f.required}
            isDisabled={saving}
            hasError={Boolean(errors[f.name])}
          />
          {errors[f.name] && <div className="invalid-feedback d-block">{errors[f.name]}</div>}
        </>
      );
    }
    const numeric = f.type === "number";
    return (
      <SDLInput
        id={`epp-r4-${f.name}`}
        label={f.name === "TGT_VAL" ? `${f.label} (lakhs)` : f.label}
        required={f.required}
        value={values[f.name]}
        onChange={(event) =>
          setField(f.name, numeric ? typedNumber(event.target.value, f.scale) : event.target.value)
        }
        maxLength={f.max || undefined}
        inputMode={numeric ? (f.scale ? "decimal" : "numeric") : undefined}
        error={errors[f.name]}
        disabled={saving}
        autoComplete="off"
        className={numeric ? "text-end" : "epp-ct-upper"}
      />
    );
  };

  return (
    <EppModal
      title={isNew ? "Add Target" : "Edit Target"}
      subtitle={isNew ? undefined : `${row.values.STATE_CODE} - ${row.stateName || row.values.DESCR}`}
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
      {SECTIONS.map((section) => {
        const list = section.names.map((n) => byName[n]).filter(Boolean);
        if (!list.length) return null;
        return (
          <div className="epp-r4-sec" key={section.title}>
            <h6 className="epp-r4-section">{section.title}</h6>
            <div className="row g-3">
              {list.map((f) => (
                <div className={f.name === "STATE_CODE" ? "col-md-6" : "col-md-3 col-6"} key={f.name}>
                  {renderField(f)}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </EppModal>
  );
};

export default R4TargetModal;
