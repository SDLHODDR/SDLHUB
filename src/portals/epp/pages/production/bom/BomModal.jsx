import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import EppSearchSelect from "../../item/EppSearchSelect";
import VendorField from "../../vendor/common/VendorField";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { numberError } from "./bomUtils";

/*
 * What each popup adds: its action and fields [name, label, type, required, options key].
 * Types: number | whole (digits only, 0 allowed) | select | site / alt (a search over the items, by that kind).
 * Operation is called Stage on the BOM page, which also asks for the item's activity (mainFields).
 */
const KINDS = {
  item: {
    title: "Item Details",
    action: "addItem",
    fields: [
      ["operation", "Operation", "number", true],
      ["itemCode", "Item", "site", true],
      ["quantity", "Quantity", "number", true],
      ["reqType", "Type", "select", false, "reqTypes"],
    ],
  },
  alt: {
    title: "Alternative Item Details",
    action: "addAlt",
    fields: [
      ["itemCode", "Item", "select", true, "lineItems"],
      ["altCode", "Alternative Item", "alt", true],
      ["quantity", "Quantity", "number", true],
    ],
  },
  prod: {
    title: "By Product Details",
    action: "addProd",
    fields: [
      ["itemCode", "Item", "site", true],
      ["quantity", "Quantity", "number", true],
    ],
  },
  test: {
    title: "Intermediate Test Details",
    action: "addTest",
    fields: [
      ["operation", "Operation", "select", true, "operations"],
      ["testId", "Intermediate Description", "select", true, "tests"],
    ],
  },
  map: {
    title: "Process Mapping",
    action: "addMap",
    fields: [
      ["processId", "Process", "select", true, "processes"],
      ["prevId", "Prev. Process", "select", false, "processes"],
      ["templateId", "Template", "select", true, "templates"],
      ["seq", "Process Seq.", "whole", true],
      ["hours", "Expected Completion Hours", "whole", true],
      ["minutes", "Expected Completion Minutes", "whole", true],
    ],
  },
};

const mainFields = (kind, fields) => {
  const named = fields.map(([name, label, ...rest]) => [name, name === "operation" ? "Stage" : label, ...rest]);
  if (kind === "item") named.splice(1, 0, ["actId", "Activity", "select", true, "activities"]);
  return named;
};

/*
 * The BOM pages' Add popup (old bom_details.php, bom_std_details.php), kind: item | alt | prod | test | map.
 *   api      the page's calls (eppBomService.js); main: the BOM page
 *   options  { reqTypes, tests, lineItems (the BOM's items), operations, activities, processes, templates }
 *   onSaved(data) gets the reloaded BOM; the popup closes.
 */
const BomModal = ({ kind, bom, api, main = false, options, onClose, onSaved }) => {
  const { title, action } = KINDS[kind];
  const fields = main ? mainFields(kind, KINDS[kind].fields) : KINDS[kind].fields;
  const [values, setValues] = useState({});
  const [labels, setLabels] = useState({}); // the chosen items' options, shown before any search
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const setField = (name, value, option) => {
    // Another process has other templates.
    setValues((v) => ({ ...v, [name]: value || "", ...(name === "processId" ? { templateId: "" } : {}) }));
    if (option !== undefined) setLabels((l) => ({ ...l, [name]: option }));
    setErrors((e) => ({ ...e, [name]: "" }));
  };

  const save = async () => {
    if (saving) return;
    const next = {};
    fields.forEach(([name, label, type, required]) => {
      const value = String(values[name] || "").trim();
      if (type === "number") {
        const e = numberError(value, label, required);
        if (e) next[name] = e;
      } else if (type === "whole") {
        if (!value) next[name] = `Please enter the ${label.toLowerCase()}.`;
        else if (!/^\d+$/.test(value)) next[name] = `${label} must be a whole number.`;
        else if (name === "minutes" && Number(value) > 59) next[name] = "Minutes can be at most 59.";
      } else if (required && !value) next[name] = `Please select the ${label.toLowerCase()}.`;
    });
    if (values.prevId && values.prevId === values.processId)
      next.prevId = "The previous process can't be the process itself.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const payload = Object.fromEntries(fields.map(([name]) => [name, String(values[name] || "").trim()]));
      const res = await api.act(bom.bomCode, action, payload);
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: title, fallback: "Unable to save." });
      setSaving(false);
    }
  };

  const listOf = (name, list) => {
    if (name !== "templateId") return options[list];
    return values.processId ? options.templates.filter((t) => t.process === values.processId) : [];
  };

  return (
    <EppModal
      title={title}
      subtitle={`${bom.bomCode} - ${bom.descr}`}
      size="lg"
      busy={saving}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={saving} />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <div className="row g-3">
        {fields.map(([name, label, type, required, list]) => (
          <div className="col-md-6" key={name}>
            {type === "site" || type === "alt" ? (
              <>
                <label className="form-label">
                  {label}
                  {required && <span className="text-danger ms-1">*</span>}
                </label>
                <EppSearchSelect
                  value={values[name] || ""}
                  current={labels[name]}
                  search={(q) => api.searchItems(type, q, bom.bomCode)}
                  onChange={(value, option) => setField(name, value, option || null)}
                  placeholder="Type a code or name"
                  isDisabled={saving}
                  hasError={Boolean(errors[name])}
                />
                {errors[name] && <div className="invalid-feedback d-block">{errors[name]}</div>}
              </>
            ) : (
              <VendorField
                type={type === "whole" ? "number" : type}
                name={name}
                label={label}
                value={values[name] || ""}
                onChange={(field, value) => setField(field, value)}
                options={listOf(name, list)}
                required={required}
                error={errors[name]}
                maxLength={type === "whole" ? (name === "minutes" ? 2 : 4) : undefined}
                disabled={saving}
                idPrefix="epp-bsd-pop"
              />
            )}
          </div>
        ))}
      </div>
    </EppModal>
  );
};

export default BomModal;
