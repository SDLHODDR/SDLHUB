import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import VendorField from "./VendorField";

const COL = "col-xl-3 col-md-4 col-sm-6";

/*
 * The Basic Info form of a Vendor Master page, laid out by `sections` as the old page:
 *   sections   [{ title, icon, fields: [[name, label, type, optionsKey, required, col]], extra }]
 *              (a null field ends the row)
 *              (optionsKey: a setup.options list or a cost-centre list key; a section's
 *              extra({ values, setValues, disabled }) renders next to its title)
 *   cctr       { ACCT_FIELD: [CCTR_FIELD, listKey] }: the cost centres load for the chosen
 *              account (the record brings the saved ones under listKey)
 *   blackList  [flagField, dateField]: the date only when the flag is Y
 *   sizesTable setup.sizes table for maxLength; loadCctr(acct) => service promise
 *   lockedWhenSaved field names entered only for a new record (e.g. a user-entered code)
 *   save(values) => service promise; onSaved(data) gets the server's data
 *   saveBlocked message shown by Save instead of saving (e.g. no record picked yet)
 *   onCancel   Cancel on a saved record closes it (back to the empty form, as the old pages'
 *              Cancel); without it (or on a new record) Cancel puts back the saved / empty values
 * `record` null = new. Cancel puts back the saved values.
 */
const VendorBasicForm = ({
  record,
  setup,
  readOnly,
  sections,
  cctr: cctrOf = {},
  blackList,
  sizesTable,
  lockedWhenSaved = [],
  loadCctr,
  save,
  onSaved,
  onCancel,
  saveBlocked = "",
  noun,
}) => {
  const blankOf = (type) => (type === "multi" ? [] : "");
  const initial = {
    ...Object.fromEntries(
      sections.flatMap((s) => s.fields.filter(Boolean).map(([name, , type]) => [name, blankOf(type)])),
    ),
    ...(record?.basic || {}),
  };
  const initialCctr = () => Object.fromEntries(Object.values(cctrOf).map(([, key]) => [key, record?.[key] || []]));
  const cctrKeys = new Set(Object.values(cctrOf).map(([, key]) => key));

  const [values, setValues] = useState(initial);
  const [cancelKey, setCancelKey] = useState(0);
  const [cctr, setCctr] = useState(initialCctr);
  const [cctrLoading, setCctrLoading] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const sizes = setup.sizes?.[sizesTable] || {};
  const [flagField, dateField] = blackList || [];

  const refreshCctr = (acctField, acct) => {
    const [, key] = cctrOf[acctField];
    if (!acct) {
      setCctr((prev) => ({ ...prev, [key]: [] }));
      return;
    }
    setCctrLoading((prev) => ({ ...prev, [key]: true }));
    loadCctr(acct)
      .then((res) => setCctr((prev) => ({ ...prev, [key]: res?.status ? res.data || [] : [] })))
      .catch((error) => !error?.cancelled && setCctr((prev) => ({ ...prev, [key]: [] })))
      .finally(() => setCctrLoading((prev) => ({ ...prev, [key]: false })));
  };

  const setField = (name, value) => {
    setValues((prev) => {
      const next = { ...prev, [name]: value };
      if (cctrOf[name]) next[cctrOf[name][0]] = "";
      if (flagField && name === flagField && value !== "Y") next[dateField] = "";
      return next;
    });
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (cctrOf[name]) refreshCctr(name, value);
  };

  const handleSave = async () => {
    if (saving || readOnly) return;
    if (saveBlocked) {
      notifyError(saveBlocked);
      return;
    }
    const next = {};
    sections.forEach((s) =>
      s.fields.filter(Boolean).forEach(([name, label, type, , required]) => {
        const value = values[name];
        if (required && (Array.isArray(value) ? !value.length : !String(value || "").trim()))
          next[name] =
            `Please ${type === "select" || type === "date" ? "select" : "enter"} the ${label.toLowerCase()}.`;
      }),
    );
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = await save(values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else
        handleError(error, { context: `Save ${String(noun || "record").toLowerCase()}`, fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const optionsFor = (key) => (cctrKeys.has(key) ? cctr[key] : setup.options?.[key] || []);
  const disabled = saving || readOnly;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      {sections.map((section, index) => (
        <div className="epp-ct-sec" key={section.title || index}>
          {section.title && (
            <div className="epp-ct-section epp-vnd-section">
              <span>
                <i className={section.icon} />
                {section.title}
              </span>
              {section.extra && (
                <span className="epp-vnd-section-extra">{section.extra({ values, setValues, disabled })}</span>
              )}
            </div>
          )}
          <div className="row g-3">
            {section.fields.map((field, i) => {
              if (!field) return <div className="w-100 m-0" key={`break-${i}`} />;
              const [name, label, type, optionsKey, required, col] = field;
              return (
                <div className={col || COL} key={name}>
                  <VendorField
                    key={`${name}-${cancelKey}`}
                    type={type}
                    name={name}
                    label={label}
                    value={values[name]}
                    onChange={setField}
                    options={optionsKey ? optionsFor(optionsKey) : undefined}
                    isLoading={Boolean(optionsKey && cctrLoading[optionsKey])}
                    required={required}
                    error={errors[name]}
                    disabled={
                      disabled ||
                      (name === dateField && values[flagField] !== "Y") ||
                      (Boolean(record) && lockedWhenSaved.includes(name))
                    }
                    maxLength={sizes[name]}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {!readOnly && (
        <div className="epp-vnd-form-actions">
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
          <CancelButton
            onClick={() => {
              if (record && onCancel) {
                onCancel();
                return;
              }
              setValues(initial);
              setErrors({});
              setCctr(initialCctr());
              setCancelKey((k) => k + 1);
            }}
            disabled={saving}
          />
        </div>
      )}
    </form>
  );
};

export default VendorBasicForm;
