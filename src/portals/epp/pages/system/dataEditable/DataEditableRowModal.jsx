import { useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { saveDataEditableRow } from "../../../services/eppDataEditableService";
import EppModal from "../../../components/common/EppModal";
import { NUMERIC, typeLabel } from "./dataEditableUtils";

const SECRET = "••••••";

// "2026-04-05 10:20:30" <-> datetime-local "2026-04-05T10:20:30"
const toLocal = (v) => (v ? v.replace(" ", "T") : "");
const fromLocal = (v) => {
  if (!v) return "";
  const [d, t = "00:00:00"] = v.split("T");
  return `${d} ${t.length === 5 ? `${t}:00` : t}`;
};

/** Checks a value as the server does (type, size, required): "" when fine. */
const checkValue = (col, value) => {
  if (value === "") return col.nullable ? "" : "Please enter a value (it can't be empty).";
  if (NUMERIC.includes(col.type)) {
    const m = /^-?(\d+)(?:\.(\d+))?$/.exec(value);
    if (!m) return "Please enter a number.";
    const decimals = (m[2] || "").replace(/0+$/, "").length;
    if (col.scale != null && decimals > Math.max(col.scale, 0)) return `Up to ${col.scale} decimal places.`;
    const digits = m[1].replace(/^0+/, "").length;
    if (col.type === "NUMBER" && col.precision != null && digits > col.precision - (col.scale || 0))
      return "The number is too large.";
    return "";
  }
  if (col.type === "DATE") return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? "" : "Please enter a valid date.";
  if (col.size && new TextEncoder().encode(value).length > col.size) return `Up to ${col.size} characters.`;
  return "";
};

/*
 * Edit popup for one row of the Editable / Dynamic Form screens. Every column of the row is
 * shown; the key, password and derived columns are read only. Only the changed columns are
 * sent, after a confirmation listing them. onSaved(row) gets the row as saved.
 *   save(key, changes)  the request (default: Editable's, with `query`)
 *   isNew               a new row (Dynamic Form): every column the table allows can be given
 *                       (col.insertable; col.required ones must be); add(values) sends them.
 */
const DataEditableRowModal = ({ query, meta, row = {}, focusColumn, onClose, onSaved, save, isNew = false, add }) => {
  const [form, setForm] = useState(() =>
    Object.fromEntries(meta.columns.map((c) => [c.name, isNew ? "" : (row[c.name] ?? "")])),
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef(null);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const canEdit = (c) => (isNew ? c.insertable : c.editable);
  // On a new row, empty is fine where the column has a default or allows NULL.
  const rule = (c) => (isNew ? { ...c, nullable: !c.required } : c);
  // Compared trimmed (CHAR columns come padded with spaces).
  const changed = meta.columns.filter((c) => canEdit(c) && (form[c.name] ?? "").trim() !== (isNew ? "" : (row[c.name] ?? "").trim()));

  const showErrors = (next) => {
    setErrors(next);
    setTimeout(() => focusFirstInvalid(bodyRef.current), 0);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!changed.length && !isNew) {
      onClose();
      return;
    }
    const next = {};
    (isNew ? meta.columns.filter(canEdit) : changed).forEach((c) => {
      const message = checkValue(rule(c), (form[c.name] ?? "").trim());
      if (message) next[c.name] = message;
    });
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    const list = isNew
      ? changed.map((c) => `${c.name}: ${form[c.name].trim()}`).join("\n")
      : changed
          .map((c) => `${c.name}: ${row[c.name] === "" ? "(empty)" : row[c.name]} → ${form[c.name].trim() || "(empty)"}`)
          .join("\n");
    const ok = await confirmAction(
      isNew ? `Add this row to ${meta.table}?` : `Save ${changed.length} change${changed.length > 1 ? "s" : ""} to ${meta.table}?`,
      list,
    );
    if (!ok) return;

    setSaving(true);
    try {
      let res;
      if (isNew) {
        res = await add(Object.fromEntries(changed.map((c) => [c.name, form[c.name].trim()])));
      } else {
        const key = Object.fromEntries(meta.keys.map((k) => [k, row[k]]));
        const changes = Object.fromEntries(changed.map((c) => [c.name, { old: row[c.name] ?? "", new: form[c.name].trim() }]));
        res = await (save ? save(key, changes) : saveDataEditableRow(query, key, changes));
      }
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data.row);
    } catch (error) {
      const fieldErrors = error?.data?.errors;
      if (fieldErrors && Object.keys(fieldErrors).some((k) => k !== "query")) showErrors(fieldErrors);
      else handleError(error, { context: "Save row", fallback: "Unable to save." });
      setSaving(false);
    }
  };

  const keyText = isNew ? "" : meta.keys.map((k) => row[k]).join(" / ");

  return (
    <EppModal
      title={isNew ? "New Record" : "Edit Record"}
      subtitle={`${meta.table}${keyText ? ` · ${keyText}` : ""}`}
      size="xl"
      busy={saving}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          <span className="epp-de-modal-note me-auto">
            {isNew
              ? "Empty columns are left out (their default applies)"
              : changed.length
                ? `${changed.length} column${changed.length > 1 ? "s" : ""} changed`
                : "No changes yet"}
          </span>
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={!isNew} disabled={!isNew && !changed.length} />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <div className="row g-3 epp-de-fields" ref={bodyRef}>
        {meta.columns.map((c) => {
          const id = `epp-de-f-${c.name}`;
          const error = errors[c.name];
          const isChanged = !isNew && changed.includes(c);
          const readOnly = !canEdit(c) || saving;
          const common = {
            id,
            className: `form-control form-control-sm${error ? " is-invalid" : ""}${isChanged ? " is-changed" : ""}`,
            disabled: readOnly,
            autoFocus: c.name === focusColumn && canEdit(c),
            autoComplete: "off",
          };
          return (
            <div className="col-md-4 col-xl-3" key={c.name}>
              <label className="form-label epp-de-label" htmlFor={id} title={c.name}>
                <span className="epp-de-label-name">
                  {c.key && <i className="ti ti-key me-1" aria-label="Key" />}
                  {c.name}
                  {canEdit(c) && !rule(c).nullable && <span className="text-danger ms-1">*</span>}
                </span>
                <span className="epp-de-type">{typeLabel(c)}</span>
              </label>
              {c.secret ? (
                <input {...common} value={SECRET} readOnly />
              ) : c.type === "DATE" && canEdit(c) ? (
                <input
                  {...common}
                  type="datetime-local"
                  step="1"
                  value={toLocal(form[c.name])}
                  onChange={(e) => setField(c.name, fromLocal(e.target.value))}
                />
              ) : (
                <input
                  {...common}
                  type="text"
                  inputMode={NUMERIC.includes(c.type) ? "decimal" : undefined}
                  value={form[c.name]}
                  maxLength={canEdit(c) && c.size && !NUMERIC.includes(c.type) ? c.size : undefined}
                  onChange={(e) => setField(c.name, e.target.value)}
                />
              )}
              {error && <div className="invalid-feedback d-block">{error}</div>}
              {isChanged && !error && (
                <div className="epp-de-was">was: {row[c.name] == null || row[c.name] === "" ? "(empty)" : row[c.name]}</div>
              )}
            </div>
          );
        })}
      </div>
    </EppModal>
  );
};

export default DataEditableRowModal;
