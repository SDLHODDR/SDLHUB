import { useEffect, useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { claimAction, getClaimOptions } from "../../../services/eppClaimService";
import { EXPIRY_TEXT, money } from "./claimUtils";

const keep = (list, value) =>
  value && !list.some((o) => o.value === value) ? [{ value, label: value }, ...list] : list;
const AMOUNT_KEYS = ["site", "invoice", "lot", "mfg", "exp", "mrp", "rate", "qty", "scheme", "taxEnv"];

/*
 * A claim item (store / HO steps): site (not for a sale return: its invoice's), invoice, lot, mfg / expiry month, MRP,
 * rate, quantity, scheme and tax environment. The scheme discount, tax and total are worked out as it is filled in
 * (nothing saved until Save). onSaved(res) gets the claim reloaded.
 * expired: from Claims - Expired (the claim by its id, no task).
 */
const ClaimLineModal = ({ claim, line, task, expired = false, onClose, onSaved }) => {
  const where = expired ? { expired: 1, id: claim.id } : {};
  const taskId = expired ? "" : task.id;
  const [form, setForm] = useState({
    site: line.lineSite || "",
    invoice: line.invoice || "",
    lot: line.lot || "",
    mfg: line.mfg || "",
    exp: line.exp || "",
    mrp: line.mrp || "",
    rate: line.rate || "",
    qty: line.qty || "",
    scheme: line.scheme || "",
    taxEnv: line.taxEnv || "",
  });
  const [errors, setErrors] = useState({});
  const [opts, setOpts] = useState(null);
  const [optsBusy, setOptsBusy] = useState(true);
  const [calc, setCalc] = useState(null); // { schemeDisc, taxAmt, net, error, expiry, months } | { failed }
  const [saving, setSaving] = useState(false);
  const optSeq = useRef(0);
  const calcSeq = useRef(0);
  const lotTimer = useRef(null);
  const calcTimer = useRef(null);
  const sr = claim.type === "SR";

  // Options came: a scheme or tax environment no longer offered is cleared; a new lot brings its stock dates.
  const applyOptions = (o, params, first) => {
    setOpts(o);
    setForm((p) => {
      const next = { ...p };
      if (first && !next.rate && o.lotRate) next.rate = o.lotRate;
      if (!first) {
        if (next.scheme && !o.schemes.some((s) => s.value === next.scheme)) next.scheme = "";
        if (next.taxEnv && !o.taxEnvs.some((s) => s.value === next.taxEnv)) next.taxEnv = "";
        if (params.lot !== undefined && o.stockMfg) next.mfg = o.stockMfg;
        if (params.lot !== undefined && o.stockExp) next.exp = o.stockExp;
      }
      return next;
    });
  };

  const requestOptions = (params, first, mine) =>
    getClaimOptions("line", { ...(expired ? where : { task: task.id }), det: line.id, ...params })
      .then((res) => mine === optSeq.current && applyOptions(ok(res, "Unable to load the item."), params, first))
      .catch((error) => {
        if (mine !== optSeq.current || error?.cancelled) return;
        handleError(error, { context: "Claims", fallback: "Unable to load the item." });
      })
      .finally(() => mine === optSeq.current && setOptsBusy(false));

  // The site's / lot's options.
  const loadOptions = (params) => {
    setOptsBusy(true);
    requestOptions(params, false, ++optSeq.current);
  };

  useEffect(() => {
    requestOptions({}, true, ++optSeq.current);
    return () => {
      clearTimeout(lotTimer.current);
      clearTimeout(calcTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The amounts for what the form has now (debounced).
  const amountsKey = AMOUNT_KEYS.map((k) => form[k]).join("|");
  useEffect(() => {
    if (!opts) return undefined;
    clearTimeout(calcTimer.current);
    const mine = ++calcSeq.current;
    calcTimer.current = setTimeout(async () => {
      try {
        const res = await claimAction("calc", taskId, { ...where, det: line.id, ...form });
        if (mine !== calcSeq.current) return;
        setCalc(ok(res, "Unable to work out the amounts."));
      } catch (error) {
        if (mine !== calcSeq.current || error?.cancelled) return;
        setCalc({ failed: error?.data?.message || "Unable to work out the amounts." });
      }
    }, 450);
    return () => clearTimeout(calcTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amountsKey, Boolean(opts)]);

  const setField = (name, raw) => {
    const value = ["mrp", "rate", "qty"].includes(name) ? String(raw).replace(/[^\d.]/g, "") : raw;
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
    if (name === "site") loadOptions({ site: value, lot: form.lot, invoice: form.invoice });
    if (name === "invoice" && sr) loadOptions({ invoice: value, lot: form.lot });
    if (name === "lot") {
      clearTimeout(lotTimer.current);
      lotTimer.current = setTimeout(
        () => loadOptions({ site: form.site, lot: value.toUpperCase(), invoice: form.invoice }),
        500,
      );
    }
  };

  const save = async () => {
    const next = {};
    if (!sr && !form.site) next.site = "Please select the site (without it the item has no amounts).";
    if (form.qty === "" || Number.isNaN(Number(form.qty))) next.qty = "Please enter the quantity.";
    if (form.mfg && form.exp && form.exp < form.mfg) next.exp = "The expiry month can't be before the mfg month.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await claimAction("saveLine", taskId, { ...where, det: line.id, ...form });
      notifySuccess(res.message);
      onSaved(ok(res, "Unable to save the item."));
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Claims", fallback: "Unable to save the item." });
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || !opts;
  const fields = [
    ...(sr
      ? []
      : [
          [
            "site",
            "Site",
            "select",
            keep(opts?.sites || [], form.site),
            true,
            "col-md-4",
            { loading: optsBusy && !opts },
          ],
        ]),
    ["invoice", "Invoice No", "select", keep(opts?.invoices || [], form.invoice), false, sr ? "col-md-6" : "col-md-4"],
    ["lot", "Lot No", "text", null, false, sr ? "col-md-6" : "col-md-4"],
    ["mfg", "Mfg Month", "month", null, false, "col-md-3 col-6"],
    ["exp", "Expiry Month", "month", null, false, "col-md-3 col-6"],
    ["mrp", "MRP", "number", null, false, "col-md-3 col-6"],
    ["rate", "Rate", "number", null, false, "col-md-3 col-6"],
    ["qty", "Quantity", "number", null, true, "col-md-3 col-6"],
    [
      "scheme",
      "Scheme",
      "select",
      [{ value: "", label: "No scheme" }, ...keep(opts?.schemes || [], form.scheme)],
      false,
      "col-md-4",
      { disabled: !(sr ? opts?.site : form.site) },
    ],
    [
      "taxEnv",
      "Tax Environment",
      "select",
      keep(opts?.taxEnvs || [], form.taxEnv),
      false,
      "col-md-5",
      { disabled: !(sr ? opts?.site : form.site) },
    ],
  ];

  return (
    <EppModal
      title={`${line.itemCode} - ${line.descr}`}
      subtitle={`Claim ${claim.claimNo}`}
      size="lg"
      busy={saving}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} disabled={busy}>
            Save
          </SaveButton>
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <VendorGrid
        fields={fields}
        values={form}
        setField={setField}
        errors={errors}
        disabled={busy}
        sizes={{ lot: 15 }}
        idPrefix="epp-clm-line"
      />
      {opts && (
        <div className="form-text">
          {sr && <>Site {opts.site || "-"} (the invoice&apos;s) · </>}
          Price list rate <b>{opts.lotRate || "-"}</b> · MRP list <b>{opts.listMrp || "-"}</b>
          {(opts.stockMfg || opts.stockExp) && (
            <>
              {" "}
              · Stock: mfg <b>{opts.stockMfg || "-"}</b>, expiry <b>{opts.stockExp || "-"}</b>
            </>
          )}
        </div>
      )}
      <div className="epp-clm-calc">
        {calc?.failed ? (
          <span className="text-danger">{calc.failed}</span>
        ) : calc ? (
          <>
            <span>
              Scheme Discount <b>{money(calc.schemeDisc)}</b>
            </span>
            <span>
              Tax <b>{money(calc.taxAmt)}</b>
            </span>
            <span>
              Total <b>{money(calc.net)}</b>
            </span>
            <span className={`epp-clm-exp-${calc.expiry}`}>{EXPIRY_TEXT[calc.expiry]}</span>
            {calc.error && <span className="text-danger">{calc.error}</span>}
          </>
        ) : (
          <span className="text-muted">Working out the amounts...</span>
        )}
      </div>
    </EppModal>
  );
};

export default ClaimLineModal;
