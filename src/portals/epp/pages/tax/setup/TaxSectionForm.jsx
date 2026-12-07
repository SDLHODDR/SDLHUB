import { useMemo, useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { getTaxCctrs, saveTaxSetup } from "../../../services/eppTaxSetupService";
import TaxField from "./TaxField";
import { TAX_CCTR_OF, TAX_SECTIONS, emptyTaxValues, maxLengthOf, requiredErrors } from "./taxSetupConfig";

/*
 * The form of one part of the tax set-up (TAX_SECTIONS[section]), with inline errors, Save and
 * Cancel. Remount it (key) to load other values.
 *   recordKey   the tax code / environment the part belongs to ("" = new code / environment)
 *   values      saved values (null = new); cctr: cost centres of the saved account
 *   isNew       the key field can be typed (a new code / environment)
 *   addRow      a list's add form: empties itself after each save
 *   inlineActions  Save / Cancel at the end of the row (the environment header, as the old page)
 *   onSaved(data)  the server's answer ({ taxCode, codes, seqCodes } or { env, envs })
 */
const TaxSectionForm = ({
  section,
  recordKey,
  values: saved,
  cctr: savedCctr,
  setup,
  readOnly = false,
  isNew = false,
  addRow = false,
  inlineActions = false,
  onSaved,
}) => {
  const initial = useMemo(() => ({ ...emptyTaxValues(section), ...(saved || {}) }), [section, saved]);
  const [values, setValues] = useState(initial);
  const [cctr, setCctr] = useState(() => savedCctr || []);
  const [cctrLoading, setCctrLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const formRef = useRef(null);
  const cctrTicket = useRef(0);
  const fields = TAX_SECTIONS[section];
  const acctField = Object.entries(TAX_CCTR_OF).find(([c]) => fields.some((f) => f[0] === c));

  const loadCctr = (acct) => {
    const ticket = ++cctrTicket.current;
    if (!acct) {
      setCctr([]);
      setCctrLoading(false);
      return;
    }
    setCctrLoading(true);
    getTaxCctrs(acct)
      .then((res) => ticket === cctrTicket.current && setCctr(res?.status ? res.data || [] : []))
      .catch((error) => !error?.cancelled && ticket === cctrTicket.current && setCctr([]))
      .finally(() => ticket === cctrTicket.current && setCctrLoading(false));
  };

  const setField = (name, value) => {
    const isAcct = acctField && acctField[1] === name;
    setValues((prev) => ({ ...prev, [name]: value, ...(isAcct ? { [acctField[0]]: "" } : {}) }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (isAcct) loadCctr(value);
  };

  const reset = (to) => {
    cctrTicket.current += 1;
    setValues(to);
    setErrors({});
    setCctr(to === initial ? savedCctr || [] : []);
    setCctrLoading(false);
    setResetKey((k) => k + 1);
  };

  const showErrors = (next) => {
    setErrors(next);
    focusFirstInvalid(formRef.current);
  };

  const handleSave = async () => {
    if (saving || readOnly) return;
    const next = requiredErrors(section, values);
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    setSaving(true);
    try {
      const res = await saveTaxSetup(section, recordKey || "", values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      if (addRow) reset({ ...emptyTaxValues(section) });
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) showErrors(error.data.errors);
      else handleError(error, { context: "Save tax set-up", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const optionsFor = (key) => (key === "cctr" ? cctr : setup.options?.[key] || []);

  const actions = !readOnly && (
    <div className={inlineActions ? "epp-tax-inline-actions" : "epp-cust-form-actions"}>
      <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={!addRow && !isNew}>
        {addRow ? "Add" : undefined}
      </SaveButton>
      <CancelButton onClick={() => reset(addRow ? { ...emptyTaxValues(section) } : initial)} disabled={saving} />
    </div>
  );

  return (
    <form
      ref={formRef}
      noValidate
      className={addRow ? "epp-cust-inline-form" : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      <div className="row g-3 align-items-start">
        {fields.map(([name, label, type, optionsKey, required, col]) => (
          <div className={col} key={name}>
            <TaxField
              key={`${name}-${resetKey}`}
              type={type}
              name={name}
              label={label}
              value={values[name]}
              onChange={setField}
              options={optionsKey ? optionsFor(optionsKey) : undefined}
              isLoading={optionsKey === "cctr" && cctrLoading}
              required={required}
              error={errors[name]}
              disabled={saving || readOnly || (type === "key" && !isNew)}
              maxLength={maxLengthOf(setup.sizes, section, name)}
            />
          </div>
        ))}
        {inlineActions && <div className="col-auto">{actions}</div>}
      </div>
      {!inlineActions && actions}
    </form>
  );
};

export default TaxSectionForm;
