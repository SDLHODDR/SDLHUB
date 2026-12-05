import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getCustomerOptions, saveCustomer } from "../../../services/eppCustomerService";
import CustField from "./CustField";

// [name, label, type, optionsKey, required, col], by section, in the old page's order. Options
// keys are setup.options lists; "cctrAr" is loaded for the chosen account. A null entry ends
// the row. (The advance account / cost centre the old page hid are kept as they are.)
const COL = "col-xl-3 col-md-4 col-sm-6";
const SECTIONS = [
  {
    fields: [
      ["CUST_NAME", "Customer Name", "text", null, true, "col-md-5"],
      ["CHQ_NAME", "Cheque Name", "text", null, false, "col-md-4"],
      ["CUST_TYPE", "Customer Type", "select", "custTypes", true, "col-md-3"],
      ["LEGAL_NAME", "Legal Name", "text", null, true, "col-md-5"],
    ],
  },
  {
    title: "A/c Information",
    icon: "ti ti-building-bank",
    fields: [
      ["BANK_NAME", "Bank Name", "text"],
      ["AC_BRANCH_NAME", "Branch Name", "text"],
      ["AC_NO", "A/c No", "text"],
      ["AC_IFSC_NO", "IFSC Code", "text"],
      ["ACCT_CODE_AR", "A/c Code Receivable", "select", "accounts", true],
      ["CCTR_CODE_AR", "Cost Center Receivable", "select", "cctrAr"],
      ["BUS_TYPE", "Business Type", "select", "busTypes"],
      ["BUS_SINCE", "Business Since", "date"],
      ["SUPPLY_TYPE", "Supply Type", "select", "supplyTypes"],
    ],
  },
  {
    title: "Other Details",
    icon: "ti ti-list-details",
    fields: [
      ["CONT_PERS", "Contact Person", "text"],
      ["CONT_PERS_TELE1", "Telephone No", "text"],
      ["EMAIL_ADDR", "Email", "email"],
      ["PAN_NO", "Pan No", "text"],
      ["CR_TERM", "Credit Terms", "select", "creditTerms"],
      ["BLACK_LISTED", "Black List", "select", "yesNo"],
      ["BLACK_LISTED_DATE", "Black List Date", "date"],
      ["TAX_TYPE", "Tax Type", "select", "taxTypes"],
      ["EMP_CODE", "Concern HO Manager", "select", "employees"],
      ["PARTY_CODE_SFM", "SFM Code", "text", null, true],
    ],
  },
];
const ALL_FIELDS = SECTIONS.flatMap((s) => s.fields.map((f) => f[0]));
const CCTR_OF = { ACCT_CODE_AR: ["CCTR_CODE_AR", "cctrAr"], ACCT_CODE_ADV: ["CCTR_CODE_ADV", "cctrAdv"] };

const emptyValues = () => Object.fromEntries(ALL_FIELDS.map((name) => [name, ""]));

/*
 * Basic Info of a customer (or of a new one: `customer` null), laid out as the old page.
 * Saving sends the customer for authorization; Cancel puts back the saved values. onSaved(data) gets { customer, customers } from the server.
 */
const CustomerBasic = ({ customer, setup, readOnly, onSaved }) => {
  const [values, setValues] = useState(() => ({ ...emptyValues(), ...(customer?.basic || {}) }));
  const [cancelKey, setCancelKey] = useState(0);
  const [cctr, setCctr] = useState(() => ({ cctrAr: customer?.cctrAr || [], cctrAdv: customer?.cctrAdv || [] }));
  const [cctrLoading, setCctrLoading] = useState({});
  const initial = { ...emptyValues(), ...(customer?.basic || {}) };
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const sizes = setup.sizes?.BCS_CUSTOMER || {};

  const loadCctr = (acctField, acct) => {
    const [, key] = CCTR_OF[acctField];
    if (!acct) {
      setCctr((prev) => ({ ...prev, [key]: [] }));
      return;
    }
    setCctrLoading((prev) => ({ ...prev, [key]: true }));
    getCustomerOptions("cctr", { acct })
      .then((res) => setCctr((prev) => ({ ...prev, [key]: res?.status ? res.data || [] : [] })))
      .catch((error) => !error?.cancelled && setCctr((prev) => ({ ...prev, [key]: [] })))
      .finally(() => setCctrLoading((prev) => ({ ...prev, [key]: false })));
  };

  const setField = (name, value) => {
    setValues((prev) => {
      const next = { ...prev, [name]: value };
      if (CCTR_OF[name]) next[CCTR_OF[name][0]] = "";
      if (name === "BLACK_LISTED" && value !== "Y") next.BLACK_LISTED_DATE = "";
      return next;
    });
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (CCTR_OF[name]) loadCctr(name, value);
  };

  const handleSave = async () => {
    if (saving || readOnly) return;
    const next = {};
    SECTIONS.forEach((s) =>
      s.fields.forEach(([name, label, type, , required]) => {
        if (required && !String(values[name] || "").trim())
          next[name] = `Please ${type === "select" ? "select" : "enter"} the ${label.toLowerCase()}.`;
      }),
    );
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = await saveCustomer("basic", customer?.code || "", values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save customer", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const optionsFor = (key) => (key === "cctrAr" || key === "cctrAdv" ? cctr[key] : setup.options?.[key] || []);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      {SECTIONS.map((section, index) => (
        <div className="epp-ct-sec" key={section.title || index}>
          {section.title && (
            <div className="epp-ct-section">
              <i className={section.icon} />
              {section.title}
            </div>
          )}
          <div className="row g-3">
            {section.fields.map(([name, label, type, optionsKey, required, col]) => (
              <div className={col || COL} key={name}>
                <CustField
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
                  disabled={saving || readOnly || (name === "BLACK_LISTED_DATE" && values.BLACK_LISTED !== "Y")}
                  maxLength={sizes[name]}
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      {!readOnly && (
        <div className="epp-cust-form-actions">
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
          <CancelButton
            onClick={() => {
              setValues(initial);
              setErrors({});
              setCctr({ cctrAr: customer?.cctrAr || [], cctrAdv: customer?.cctrAdv || [] });
              setCancelKey((k) => k + 1);
            }}
            disabled={saving}
          />
        </div>
      )}
    </form>
  );
};

export default CustomerBasic;
