import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getPfEntry, savePfEntry } from "../../../services/eppPfService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";

const TITLES = { opening: "Opening Balance", adjust: "Opening Balance Adjustment", month: "PF For Month" };
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const SIGNED = /^-?\d{1,12}(\.\d{1,2})?$/;

const str = (value) => (value === null || value === undefined ? "" : String(value));
const fixed = (value) => (Number.isFinite(Number(value)) ? Number(value).toFixed(2) : "0.00");
// Months of interest left in the year for a month's contribution: Apr 11 ... Mar 0 (as the server).
const monthsLeft = (prd) => (15 - Number(String(prd).slice(4, 6))) % 12;

const checkAmounts = (values, fields, pattern) => {
  const errors = {};
  fields.forEach(([name, label]) => {
    const value = str(values[name]).trim();
    if (value && !pattern.test(value)) errors[name] = `${label} must be a number with at most 2 decimals.`;
  });
  return errors;
};

/*
 * The PF popups (old pf_contribution_details.php):
 *   opening  the first opening balance (pre-2009 joiners): month, employee / employer share, pension
 *   adjust   an opening row: its figures and interest (read-only) and the adjustments
 *   month    a month (new: entry.id blank): interest %, shares, pension and withdrawals; the
 *            interest amounts are shown as worked out (the server saves the same)
 * onSaved(ledger) gets the reloaded ledger.
 */
const PfEntryModal = ({ employee, entry, onClose, onSaved }) => {
  const { kind, id = "" } = entry;
  const [data, setData] = useState(null);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getPfEntry(employee.code, kind, id)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the details.");
        if (!active) return;
        const d = res.data;
        setData(d);
        const next = {};
        Object.entries(d).forEach(([key, value]) => {
          if (/^[A-Z_]+$/.test(key)) next[key] = typeof value === "number" ? fixed(value) : str(value);
        });
        if (kind === "month" && !d.id) next.INT_PERC = "";
        setValues(next);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load PF details", fallback: "Unable to load the details." });
        onClose();
      });
    return () => {
      active = false;
    };
  }, [employee.code, kind, id, onClose]);

  const setField = (name, value) => {
    setValues((prev) => {
      const next = { ...prev, [name]: value };
      // A new month: its year's rate as the interest %.
      if (name === "PRD_CODE" && kind === "month" && data?.rates?.[value] !== undefined)
        next.INT_PERC = str(data.rates[value]);
      return next;
    });
    setErrors((prev) => ({ ...prev, [name]: "", ...(name === "PRD_CODE" ? { INT_PERC: "" } : {}) }));
  };

  const validate = () => {
    if (kind === "opening") {
      const e = checkAmounts(
        values,
        [
          ["PF_AMT", "Employee share"],
          ["EPF_AMT", "Employer share"],
          ["EFPF_AMT", "Pension contribution"],
        ],
        AMOUNT,
      );
      if (!values.PRD_CODE) e.PRD_CODE = "Please select the month.";
      return e;
    }
    if (kind === "adjust")
      return checkAmounts(
        values,
        [
          ["PF_AMT_ADJ", "Employee adjustment"],
          ["EPF_AMT_ADJ", "Employer adjustment"],
          ["EFPF_AMT_ADJ", "Pension adjustment"],
        ],
        SIGNED,
      );
    const e = checkAmounts(
      values,
      [
        ["INT_PERC", "Interest %"],
        ["PF_AMT", "Employee share"],
        ["EPF_AMT", "Employer share"],
        ["EFPF_AMT", "Pension contribution"],
        ["PF_WDR", "Employee withdrawal"],
        ["EPF_WDR", "Employer withdrawal"],
      ],
      AMOUNT,
    );
    if (!data.id && !values.PRD_CODE) e.PRD_CODE = "Please select the month.";
    if (!e.INT_PERC && Number(values.INT_PERC || 0) > 100) e.INT_PERC = "Interest % can't be more than 100.";
    return e;
  };

  const handleSave = async () => {
    if (saving || !data) return;
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await savePfEntry(employee.code, kind, { ...values, id: data.id || "" });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save PF details", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const grid = (fields) => (
    <VendorGrid
      fields={fields}
      values={values}
      setField={setField}
      errors={errors}
      disabled={saving}
      idPrefix={`epp-pf-${kind}`}
    />
  );
  const col = "col-md-4";

  let body = <SDLPageLoader />;
  if (data && kind === "opening") {
    body = grid([
      ["PRD_CODE", "Month", "select", data.periods, true, col],
      ["PF_AMT", "Employee Share", "number", null, false, col],
      ["EPF_AMT", "Employer Share", "number", null, false, col],
      ["EFPF_AMT", "Pension Contribution", "number", null, false, col],
    ]);
  }
  if (data && kind === "adjust") {
    const ro = { disabled: true };
    body = (
      <>
        <p className="mb-3">
          Balance as on <b>{data.month}</b>. Only the adjustments can be changed; Recalculate carries them forward.
        </p>
        {[
          ["PF", "Employee Share"],
          ["EPF", "Employer Share"],
          ["EFPF", "Pension Contribution"],
        ].map(([p, label]) => (
          <div key={p} className="mb-2">
            {grid([
              [`${p}_AMT`, label, "number", null, false, col, ro],
              [`${p}_INT`, "Interest", "number", null, false, col, ro],
              [`${p}_AMT_ADJ`, "Adjusted", "formula", null, false, col],
            ])}
          </div>
        ))}
      </>
    );
  }
  if (data && kind === "month") {
    const prd = data.id ? data.PRD_CODE : values.PRD_CODE;
    const left = prd ? monthsLeft(prd) : 0;
    const rate = Number(values.INT_PERC || 0);
    const interest = (amount, withdrawal) =>
      prd ? fixed(((Number(amount || 0) - Number(withdrawal || 0)) * rate * left) / 1200) : "0.00";
    const shown = {
      ...values,
      PF_INT: interest(values.PF_AMT, values.PF_WDR),
      EPF_INT: interest(values.EPF_AMT, values.EPF_WDR),
    };
    body = (
      <>
        <VendorGrid
          fields={[
            data.id
              ? ["MONTH", "Month", "text", null, false, col, { disabled: true }]
              : ["PRD_CODE", "Month", "select", data.periods, true, col],
            ["INT_PERC", "Interest (%)", "number", null, false, col],
          ]}
          values={{ ...values, MONTH: data.monthLabel }}
          setField={setField}
          errors={errors}
          disabled={saving}
          idPrefix="epp-pf-month"
        />
        <h6 className="epp-pf-subhead">Deposit</h6>
        <VendorGrid
          fields={[
            ["PF_AMT", "Employee Share", "number", null, false, col],
            ["PF_INT", "Interest Amount", "number", null, false, col, { disabled: true }],
            ["EFPF_AMT", "Pension Contribution", "number", null, false, col],
            ["EPF_AMT", "Employer Share", "number", null, false, col],
            ["EPF_INT", "Interest Amount", "number", null, false, col, { disabled: true }],
          ]}
          values={shown}
          setField={setField}
          errors={errors}
          disabled={saving}
          idPrefix="epp-pf-month"
        />
        <h6 className="epp-pf-subhead">Withdrawal</h6>
        {grid([
          ["PF_WDR", "Employee Share", "number", null, false, col],
          ["EPF_WDR", "Employer Share", "number", null, false, col],
        ])}
        {prd && (
          <div className="form-text mt-2">
            Interest is for the {left} month(s) left in the year, on the share less its withdrawal.
          </div>
        )}
      </>
    );
  }

  return (
    <EppModal
      title={TITLES[kind]}
      subtitle={`${employee.code} - ${employee.name}`}
      size="lg"
      busy={saving}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} disabled={!data} />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      {body}
    </EppModal>
  );
};

export default PfEntryModal;
