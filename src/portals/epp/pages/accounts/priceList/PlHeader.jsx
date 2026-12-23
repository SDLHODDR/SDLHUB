import { useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { savePriceListHeader } from "../../../services/eppAccountsService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { KIND_TYPE } from "./plUtils";

/*
 * The price list row of the price list screens: "Type : <kind>", the Price List picker and Save / Cancel.
 *   base      pick one of the MRP lists; Save makes the header of one not saved yet
 *   special, budgeted  pick a saved list, or type a new code and Save it
 *   derived   as special, plus the Ratio (required), which Save also changes on a saved list
 * onPick(code) when another list is picked ("" = none); onSaved({ code, lists }).
 */
const PlHeader = ({ kind, lists, sizes, value, onPick, onSaved }) => {
  const [draft, setDraft] = useState(""); // a new code typed in the picker
  const current = lists.find((l) => l.value === value) || null;
  const [ratio, setRatio] = useState(current?.ratio || "");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [box, setBox] = useState(null);

  const isNew = Boolean(draft) && value === draft && !current;
  const options = isNew ? [...lists, { value: draft, label: `${draft} (new)` }] : lists;
  const canSave = isNew || (kind === "base" && current && !current.saved) || (kind === "derived" && current);
  const max = sizes?.PRICE_LIST || 5;

  const pick = (code) => {
    setErrors({});
    setDraft("");
    const l = lists.find((x) => x.value === code);
    setRatio(l?.ratio || "");
    onPick(code);
  };

  const addNew = (input) => {
    const code = String(input || "").trim().toUpperCase();
    setErrors({});
    if (!/^[A-Z0-9]+$/.test(code)) {
      setErrors({ list: "Price list can have only letters and digits." });
      return null;
    }
    if (code.length > max) {
      setErrors({ list: `Price list can be at most ${max} characters.` });
      return null;
    }
    if (lists.some((l) => l.value === code)) {
      pick(code);
      return null;
    }
    setDraft(code);
    setRatio("");
    onPick(code);
    return null;
  };

  const save = async () => {
    const next = {};
    if (!value) next.list = "Please select the price list.";
    if (kind === "derived" && !String(ratio).trim()) next.ratio = "Please enter the ratio.";
    else if (kind === "derived" && !/^\d+(\.\d+)?$/.test(String(ratio).trim())) next.ratio = "Ratio must be a number.";
    if (Object.keys(next).length) {
      setErrors(next);
      setTimeout(() => focusFirstInvalid(box), 0);
      return;
    }
    setSaving(true);
    try {
      const res = await savePriceListHeader(kind, value, isNew, ratio);
      const data = ok(res, "Unable to save.");
      notifySuccess(res.message || "Saved.");
      setDraft("");
      onSaved(data);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        setTimeout(() => focusFirstInvalid(box), 0);
      } else handleError(error, { context: "Save price list", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="row g-3 epp-pl-filters" ref={setBox}>
      <div className="col-xl-2 col-md-3 col-sm-6">
        <label className="form-label">Type</label>
        <div className="form-control-plaintext fw-semibold">{KIND_TYPE[kind]}</div>
      </div>
      <div className="col-xl-4 col-md-5">
        <label className="form-label">
          Price List<span className="text-danger ms-1">*</span>
        </label>
        <SDLReactSelect
          value={value}
          options={options}
          onChange={(next) => pick(next || "")}
          placeholder={kind === "base" ? `Select price list (${lists.length})` : "Select, or type a new code"}
          allowAddNew={kind !== "base"}
          onAddNew={addNew}
          isDisabled={saving}
          hasError={Boolean(errors.list)}
        />
        {errors.list && <div className="invalid-feedback d-block">{errors.list}</div>}
        {current && !current.saved && kind === "base" && (
          <div className="form-text">This price list isn&apos;t saved yet. Save it to add its rates.</div>
        )}
      </div>
      {kind === "derived" && (
        <div className="col-xl-2 col-md-4 col-sm-6">
          <label className="form-label" htmlFor="epp-pl-ratio">
            Ratio (%)<span className="text-danger ms-1">*</span>
          </label>
          <input
            id="epp-pl-ratio"
            type="text"
            inputMode="decimal"
            className={`form-control${errors.ratio ? " is-invalid" : ""}`}
            value={ratio}
            maxLength={15}
            onChange={(e) => {
              setRatio(e.target.value);
              setErrors((p) => ({ ...p, ratio: "" }));
            }}
            disabled={saving || !value}
          />
          {errors.ratio && <div className="invalid-feedback d-block">{errors.ratio}</div>}
        </div>
      )}
      <div className="col-auto d-flex gap-2">
        {canSave && <SaveButton onClick={save} isSubmitting={saving} isEditing={kind === "derived" && Boolean(current)} />}
        <CancelButton onClick={() => pick("")} disabled={saving || !value} />
      </div>
    </div>
  );
};

export default PlHeader;
