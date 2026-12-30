import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import Badge from "../../../../../shared/components/Badge";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import SDLTabsComponent from "../../../../hrms/components/tabs/SDLTabsComponent";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  getPoVoucher,
  getPoVoucherGrn,
  getPoVoucherSupplier,
  savePoVoucher,
  savePoVoucherAdj,
  savePoVoucherGrns,
  sendPoVoucher,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker, VoucherMeta } from "./VoucherHeader";
import VoucherTable from "./VoucherTable";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { codeText, isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Purchase Voucher";
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", Y: "bg-success" };
const MAX_RND = 100;
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;
/** "1234.5" -> "1,234.50" (2 decimals) / "1,234.500" (3). */
const fmt = (v, d = 2) => num(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
/** 2 decimals, or 3 when the amount has a third (GRNs can). */
const fmtA = (v) => fmt(v, /\.\d\d[1-9]/.test(String(v ?? "")) ? 3 : 2);
/** A saved amount as typed ("" for 0). */
const typed = (v) => (num(v) ? String(v) : "");

/** An amount error for a typed value, or "". */
const amountError = (value, { decimals = 2, negative = false } = {}) => {
  const v = String(value ?? "").replace(/,/g, "").trim();
  if (v === "") return "";
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(v)) return "Please enter the amount as a number.";
  if (v.startsWith("-") && !negative) return "The amount can't be negative.";
  if ((v.split(".")[1] || "").length > decimals) return `The amount can have at most ${decimals} decimals.`;
  return "";
};

/** "2026-12-24" + 30 days -> "2027-01-23" ("" when there's no date). */
const addDays = (iso, days) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (Number(days) || 0)));
  return dt.toISOString().slice(0, 10);
};

/** The voucher's head: supplier, bill, credit term / due date, rounding. `voucher` null = a new one. */
const HeaderForm = ({ page, voucher, readOnly, busy, onSaved, onNew, onSend }) => {
  const ctx = page.context;
  const v0 = voucher;
  const [info, setInfo] = useState(v0 ? { paidTillDate: v0.paidTillDate, msme: v0.msme } : null);
  const infoSeq = useRef(0);
  const [f, bindForm] = useCoaForm(
    v0
      ? {
          date: v0.date, supp: v0.supp, crTerm: v0.crTerm, billNo: v0.billNo, billDate: v0.billDate, dueOn: v0.dueOn,
          submitBy: v0.submitBy, submitDate: v0.submitDate, remarks: v0.remarks, rndAcct: v0.rndAcct, rndAmt: typed(v0.rndAmt),
        }
      : {
          date: ctx.today, supp: "", crTerm: "", billNo: "", billDate: "", dueOn: "B", submitBy: "", submitDate: ctx.today,
          remarks: "", rndAcct: page.rndAcct || "", rndAmt: "",
        },
    (v) => {
      const e = requireFields(v, {
        date: "Please enter the voucher date.",
        supp: "Please select the supplier.",
        crTerm: "Please select the credit term.",
        billNo: "Please enter the bill no.",
        billDate: "Please enter the bill date.",
        dueOn: "Please select what the due date counts from.",
        submitDate: "Please enter the document submitted date.",
      });
      if (v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)) {
        e.date = `The voucher date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`;
      }
      if (v.billDate && v.billDate > ctx.today) e.billDate = "The bill date can't be after today.";
      if (v.submitDate && v.submitDate > ctx.today) e.submitDate = "The document submitted date can't be after today.";
      const bad = amountError(v.rndAmt, { negative: true });
      if (bad) e.rndAmt = bad;
      else if (Math.abs(num(v.rndAmt)) > MAX_RND) e.rndAmt = `The rounding can be at most ${MAX_RND} either way.`;
      else if (num(v.rndAmt) && !v.rndAcct) e.rndAcct = "Please select the rounding account.";
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving || busy;

  const pickSupplier = (code) => {
    f.setField("supp", code);
    const mine = ++infoSeq.current;
    setInfo(null);
    if (!code) return;
    getPoVoucherSupplier(code)
      .then((res) => {
        if (mine !== infoSeq.current) return;
        const i = ok(res, "Unable to load the supplier.").info || {};
        setInfo(i);
        if (i.crTerm && !(v0 && code === v0.supp)) f.setField("crTerm", i.crTerm);
      })
      .catch((error) => {
        if (mine === infoSeq.current && !error?.cancelled) handleError(error, { context: TITLE, fallback: "Unable to load the supplier." });
      });
  };
  const setField = (name, value) => {
    if (value === v[name]) return;
    if (name === "supp") pickSupplier(value);
    else f.setField(name, value);
  };

  const term = page.creditTerms.find((t) => t.value === v.crTerm);
  const days = term?.days ?? 0;
  let due = "";
  if (v.dueOn === "B") due = v.billDate ? isoText(addDays(v.billDate, days)) : "From the bill date";
  else if (v.dueOn === "T") due = v.date ? isoText(addDays(v.date, days)) : "";
  else if (v0 && v0.dueOn === v.dueOn && v0.dueDate && v0.creditDays === String(days)) due = isoText(v0.dueDate);
  else if (v.dueOn) due = v.dueOn === "G" ? "From the latest GRN date" : "From the QC release date";
  const rndOk = !amountError(v.rndAmt, { negative: true });
  const net = num(v0?.bill) - num(v0?.adjusted) + (rndOk ? num(v.rndAmt) : num(v0?.rndAmt));
  const suppChanged = v0 && v.supp !== v0.supp && (v0.grns.some((g) => g.amount !== "") || v0.adjustments.some((a) => a.amount !== ""));
  const unsaved = v0 && Object.keys(v).some((k) => String(v[k] ?? "") !== String(k === "rndAmt" ? typed(v0.rndAmt) : v0[k] ?? ""));
  const col = "col-lg-3 col-md-6";

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => savePoVoucher({ ...values, id: v0?.id || "" }), onSaved);
      }}
    >
      <VendorGrid
        idPrefix="epp-pv"
        fields={[
          ["date", "Date", "date", null, true, col],
          ["supp", "Supplier", "select", page.suppliers, true, "col-lg-6 col-md-6"],
          ["crTerm", "Credit Term", "select", pickable(page.creditTerms, v0?.crTerm), true, col],
          ["billNo", "Bill No", "text", null, true, col],
          ["billDate", "Bill Date", "date", null, true, col],
          ["dueOn", "Due Date On", "select", page.dueOn, true, col],
          ["submitBy", "Document Submitted By", "select", pickable(page.employees, v0?.submitBy), false, col],
          ["submitDate", "Document Submitted On", "date", null, true, col],
          ["remarks", "Remarks", "text", null, false, "col-lg-9 col-md-6"],
          ["rndAcct", "Rounding A/c", "select", pickable(page.accounts, v0?.rndAcct), num(v.rndAmt) !== 0, "col-lg-6 col-md-6"],
          ["rndAmt", "Rounding Amount", "text", null, false, col],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ billNo: 30, remarks: 100, rndAmt: 10 }}
      />
      {suppChanged && !readOnly && <div className="text-warning small mt-1">Saving with another supplier takes this voucher&apos;s GRNs and adjustments off.</div>}
      {info && (
        <div className="d-flex flex-wrap gap-4 mt-2 small">
          <span className="text-danger fw-semibold">Total Payment Till Date: {fmt(info.paidTillDate)}</span>
          {info.msme ? <span className="text-info fw-semibold">MSME Number: {info.msme}</span> : null}
        </div>
      )}
      <div className="epp-mv-facts mt-3">
        <div>
          <span className="text-muted">Bill Amount</span>
          <strong>{fmtA(v0?.bill)}</strong>
        </div>
        <div>
          <span className="text-muted">Adjusted Amount</span>
          <strong>{fmt(v0?.adjusted)}</strong>
        </div>
        <div>
          <span className="text-muted">Net Amount</span>
          <strong className={net < 0 ? "text-danger" : ""}>{fmt(net)}</strong>
        </div>
        <div>
          <span className="text-muted">Due Date</span>
          <strong>{due || "-"}</strong>
        </div>
      </div>
      <div className="form-text">The bill amount is what the GRNs below are taken for; the net is it less the adjustments, plus the rounding.</div>
      {(!readOnly || (v0 && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} disabled={busy} isEditing={Boolean(v0)} />}
          {!readOnly && v0 && v0.status === "N" && (
            <button type="button" className="btn btn-warning" onClick={onSend} disabled={busy || f.saving || unsaved || !v0.canSend}>
              {busy ? "Processing..." : "Send for Authorization"}
            </button>
          )}
          {v0 && onNew && <CancelButton onClick={onNew} disabled={f.saving || busy} />}
        </div>
      )}
      {!readOnly && v0 && v0.status === "N" && (unsaved || !v0.canSend) && (
        <div className="text-center text-muted small mt-1">
          {unsaved ? "Save the changes first." : "Pick its GRNs first (and keep the net amount from going below zero)."}
        </div>
      )}
    </form>
  );
};

/** A GRN's details popup (old po_vouch_details.php). */
const GrnModal = ({ id, onClose }) => {
  const [grn, setGrn] = useState(null);
  useEffect(() => {
    let active = true;
    getPoVoucherGrn(id)
      .then((res) => active && setGrn(ok(res, "Unable to load the GRN.").grn))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the GRN." });
        onClose();
      });
    return () => {
      active = false;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- onClose is fixed per popup
  const facts = grn
    ? [
        ["Purchase Order", grn.po],
        ["Order Amount", fmt(grn.orderAmount, 2)],
        ["Date", grn.date],
        ["Supplier", grn.supplier],
        ["LR No", grn.lrNo],
        ["Lorry No", grn.lorryNo],
        ["LR Date", grn.lrDate],
        ["DC No", grn.dcNo],
        ["Gross Amount", fmt(grn.gross)],
        ["Tax Amount", fmt(grn.tax)],
        ["Total Amount", fmt(grn.total, 3)],
      ]
    : [];
  return (
    <EppModal title="Purchase Receipt" subtitle={`GRN ${id}`} size="xl" onClose={onClose} footer={<CancelButton onClick={onClose}>Close</CancelButton>}>
      {!grn ? (
        <div className="text-center text-muted py-4">Loading the GRN...</div>
      ) : (
        <>
          <div className="row g-2 mb-3">
            {facts.map(([label, value]) => (
              <div key={label} className="col-lg-3 col-md-4 col-6">
                <div className="text-muted small">{label}</div>
                <div>{value || "-"}</div>
              </div>
            ))}
          </div>
          <SDLDataTable
            data={grn.items}
            dataKey="id"
            rows={10}
            tableStyle={{ minWidth: "860px" }}
            emptyMessage="No items."
            columns={[
              { field: "item", header: "Item", body: (r) => codeText(r.item, r.descr) },
              { field: "rate", header: "Rate", alignHeader: "right", className: "text-end" },
              { field: "qty", header: "Received Qty", alignHeader: "right", className: "text-end" },
              { header: "Tax Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => fmt(r.tax) },
              { header: "Total Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => fmt(r.net) },
              { field: "lot", header: "Lot No" },
              { field: "mfgDate", header: "Mfg. Date" },
              { field: "expiryDate", header: "Expiry Date" },
            ]}
          />
        </>
      )}
    </EppModal>
  );
};

/** The GRNs tab: the supplier's open GRNs with what this voucher takes of each. */
const GrnTab = ({ voucher, readOnly, busy, onSaved, onView }) => {
  const name = (g) => `grn_${g.id}`;
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState(false);
  const [touched, setTouched] = useState(() => new Set()); // rows typed in while "Taken only" is on stay listed (else clearing one to retype it hides it)
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(voucher.grns.map((g) => [name(g), typed(g.amount)])),
    (vals) => {
      const e = {};
      voucher.grns.forEach((g) => {
        const field = name(g);
        const bad = amountError(vals[field], { decimals: 3 });
        if (bad) e[field] = bad;
        else if (num(vals[field]) > num(g.left) + 0.00001) e[field] = `At most ${fmtA(g.left)} of this GRN can be taken.`;
      });
      return e;
    },
    TITLE,
  );
  useEffect(() => {
    if (Object.values(f.errors).some(Boolean)) setPicked(true); // eslint-disable-line react-hooks/set-state-in-effect
  }, [f.errors]);
  const full = (g) => num(g.left) !== 0 && num(g.typed) === num(g.left);
  const q = filter.trim().toUpperCase();
  const all = voucher.grns.map((g) => ({ ...g, typed: f.values[name(g)] ?? "", error: f.errors[name(g)] || "" }));
  const rows = all.filter(
    (g) =>
      (!picked || num(g.typed) || g.error || touched.has(g.id)) &&
      (!q || [g.id, g.po, g.dcNo, g.ordTypeName].some((x) => String(x).toUpperCase().includes(q))),
  );
  const setAmount = (g, value) => {
    if (!touched.has(g.id)) setTouched((prev) => new Set(prev).add(g.id));
    f.setField(name(g), value);
  };
  const total = all.reduce((s, g) => s + (amountError(g.typed, { decimals: 3 }) ? 0 : num(g.typed)), 0);
  const count = all.filter((g) => num(g.typed)).length;

  const columns = [
    ...(readOnly
      ? []
      : [
          {
            header: "",
            style: { width: "40px" },
            body: (g) => (
              <input
                type="checkbox"
                className="form-check-input"
                aria-label={`Take GRN ${g.id} in full`}
                checked={full(g)}
                disabled={f.saving || busy || !num(g.left)}
                onChange={(event) => setAmount(g, event.target.checked ? typed(g.left) : "")}
              />
            ),
          },
        ]),
    {
      field: "id",
      header: "GRN",
      body: (g) => (
        <>
          <div>{g.id}</div>
          <div className="text-muted small">
            PO {g.po} · {g.date}
            {g.dcNo ? ` · DC ${g.dcNo}` : ""}
          </div>
          <div className="text-muted small">{g.ordTypeName || g.ordType}</div>
        </>
      ),
    },
    {
      header: "Cost Center / Analysis",
      body: (g) => (
        <>
          <div>{g.cctr ? codeText(g.cctr, g.cctrName) : "-"}</div>
          {g.anal ? <div className="text-muted small">{codeText(g.anal, g.analName)}</div> : null}
        </>
      ),
    },
    { header: "Total", alignHeader: "right", className: "text-end text-nowrap", body: (g) => fmtA(g.total) },
    { header: "Returned", alignHeader: "right", className: "text-end text-nowrap", body: (g) => fmtA(g.returned) },
    { header: "Adjusted", alignHeader: "right", className: "text-end text-nowrap", body: (g) => fmtA(g.adjusted) },
    { header: "Unconf. Return", alignHeader: "right", className: "text-end text-nowrap", body: (g) => fmtA(g.unconfReturns) },
    { header: "Debit Note", alignHeader: "right", className: "text-end text-nowrap", body: (g) => fmtA(g.debitNotes) },
    {
      header: readOnly ? "Taken" : "Amount",
      alignHeader: "right",
      style: { width: "170px" },
      body: (g) =>
        readOnly ? (
          <div className="text-end">{fmtA(g.typed)}</div>
        ) : (
          <>
            <input
              id={`epp-pvg-${g.id}`}
              aria-label={`Amount of GRN ${g.id}`}
              inputMode="decimal"
              maxLength={20}
              className={`form-control form-control-sm text-end${g.error ? " is-invalid" : ""}`}
              value={g.typed}
              placeholder={fmtA(g.left)}
              onChange={(event) => setAmount(g, event.target.value)}
              disabled={f.saving || busy}
            />
            {g.error ? <div className="invalid-feedback d-block">{g.error}</div> : null}
          </>
        ),
    },
    {
      header: "",
      style: { width: "50px" },
      body: (g) => (
        <button type="button" className="btn btn-sm btn-outline-secondary" title="GRN details" aria-label={`Details of GRN ${g.id}`} onClick={() => onView(g.id)}>
          <i className="ti ti-search" />
        </button>
      ),
    },
  ];

  return (
    <div ref={bindForm}>
      <div className="d-flex flex-wrap gap-3 align-items-center justify-content-between mb-2">
        <input
          type="search"
          className="form-control"
          style={{ maxWidth: "320px" }}
          placeholder="Search GRN, PO, DC no or order type"
          aria-label="Search the GRNs"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
        {!readOnly && (
          <div className="form-check mb-0">
            <input
              id="epp-pvg-picked"
              type="checkbox"
              className="form-check-input"
              checked={picked}
              onChange={(event) => {
                setTouched(new Set());
                setPicked(event.target.checked);
              }}
            />
            <label className="form-check-label" htmlFor="epp-pvg-picked">
              Taken only
            </label>
          </div>
        )}
      </div>
      <SDLDataTable
        data={rows}
        columns={columns}
        dataKey="id"
        rows={10}
        tableStyle={{ minWidth: "1100px" }}
        emptyMessage={readOnly ? "No GRNs on this voucher." : "No open GRNs of this supplier at this site."}
      />
      <div className="d-flex flex-wrap gap-3 justify-content-between align-items-center mt-3">
        <div className="form-text mt-0">
          {readOnly ? "" : "Tick a GRN to take all that is left on it, or type a part. An empty amount leaves it off. "}
          Returns are adjusted through their debit notes on the Adjustment tab.
        </div>
        <div>
          <span className="text-muted me-2">{count} GRN(s), total</span>
          <strong>{fmtA(total.toFixed(3))}</strong>
        </div>
      </div>
      {!readOnly && (
        <div className="d-flex justify-content-center mt-3">
          <SaveButton
            type="button"
            isSubmitting={f.saving}
            disabled={busy}
            onClick={() =>
              f.save(
                (vals) => savePoVoucherGrns(voucher.id, voucher.grns.map((g) => ({ id: g.id, amount: vals[name(g)] || "" }))),
                onSaved,
              )
            }
          >
            Save GRNs
          </SaveButton>
        </div>
      )}
    </div>
  );
};

/** The Adjustment tab: the supplier's advances and debit notes this voucher adjusts. */
const AdjTab = ({ voucher, readOnly, busy, onSaved }) => {
  const name = (a) => `adj_${a.payId}`;
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(voucher.adjustments.map((a) => [name(a), typed(a.amount)])),
    (vals) => {
      const e = {};
      let total = 0;
      voucher.adjustments.forEach((a) => {
        const field = name(a);
        const bad = amountError(vals[field]);
        if (bad) e[field] = bad;
        else if (num(vals[field]) > num(a.left) + 0.00001) e[field] = `At most ${fmt(a.left)} is left to adjust.`;
        else total += num(vals[field]);
      });
      if (!Object.keys(e).length && total > num(voucher.bill) + num(voucher.rndAmt) + 0.00001) {
        e.adjustments = `The adjustments (${fmt(total)}) are more than the voucher's GRNs plus rounding (${fmt(num(voucher.bill) + num(voucher.rndAmt))}).`;
      }
      return e;
    },
    TITLE,
  );
  const rows = voucher.adjustments.map((a) => ({ ...a, typed: f.values[name(a)] ?? "", error: f.errors[name(a)] || "" }));
  const total = rows.reduce((s, a) => s + (amountError(a.typed) ? 0 : num(a.typed)), 0);
  const columns = [
    ...(readOnly
      ? []
      : [
          {
            header: "",
            style: { width: "40px" },
            body: (a) => (
              <input
                type="checkbox"
                className="form-check-input"
                aria-label={`Adjust ${a.ref} in full`}
                checked={num(a.left) !== 0 && num(a.typed) === num(a.left)}
                disabled={f.saving || busy || !num(a.left)}
                onChange={(event) => f.setField(name(a), event.target.checked ? typed(a.left) : "")}
              />
            ),
          },
        ]),
    {
      field: "ref",
      header: "Reference No",
      body: (a) => (
        <>
          <div>{a.ref}</div>
          <Badge text={a.serName} className={a.ser === "DRNPAY" ? "bg-info" : "bg-primary"} />
        </>
      ),
    },
    { field: "date", header: "Date" },
    { header: "Amount", alignHeader: "right", className: "text-end text-nowrap", body: (a) => fmt(a.tot) },
    { header: "Adjusted", alignHeader: "right", className: "text-end text-nowrap", body: (a) => fmt(a.adjusted) },
    { header: "Left", alignHeader: "right", className: "text-end text-nowrap", body: (a) => fmt(a.left) },
    {
      header: readOnly ? "Adjusted Here" : "Adjustment Amount",
      alignHeader: "right",
      style: { width: "170px" },
      body: (a) =>
        readOnly ? (
          <div className="text-end">{fmt(a.typed)}</div>
        ) : (
          <>
            <input
              id={`epp-pva-${a.payId}`}
              aria-label={`Adjustment of ${a.ref}`}
              inputMode="decimal"
              maxLength={18}
              className={`form-control form-control-sm text-end${a.error ? " is-invalid" : ""}`}
              value={a.typed}
              onChange={(event) => {
                f.setField(name(a), event.target.value);
                f.setErrors((prev) => ({ ...prev, adjustments: "" }));
              }}
              disabled={f.saving || busy}
            />
            {a.error ? <div className="invalid-feedback d-block">{a.error}</div> : null}
          </>
        ),
    },
  ];
  return (
    <div ref={bindForm}>
      <SDLDataTable
        data={rows}
        columns={columns}
        dataKey="payId"
        rows={10}
        tableStyle={{ minWidth: "760px" }}
        emptyMessage={readOnly ? "This voucher adjusts nothing." : "No open advances or debit notes of this supplier at this site."}
      />
      <div className="d-flex justify-content-end mt-3">
        <span className="text-muted me-2">Total</span>
        <strong>{fmt(total)}</strong>
      </div>
      {f.errors.adjustments && <div className="text-danger small text-center mt-2">{f.errors.adjustments}</div>}
      {!readOnly && voucher.adjustments.length > 0 && (
        <div className="d-flex justify-content-center mt-3">
          <SaveButton
            type="button"
            isSubmitting={f.saving}
            disabled={busy}
            onClick={() =>
              f.save((vals) => savePoVoucherAdj(voucher.id, voucher.adjustments.map((a) => ({ payId: a.payId, amount: vals[name(a)] || "" }))), onSaved)
            }
          >
            Save Adjustments
          </SaveButton>
        </div>
      )}
    </div>
  );
};

/** Returns against the GRNs and the supplier's GRNs waiting for QC (as the old page showed them). */
const GrnNotes = ({ voucher }) => {
  if (!voucher.returns.length && !voucher.qcPending.length) return null;
  return (
    <div className="row g-3 mt-2">
      {voucher.returns.length > 0 && (
        <div className="col-lg-7">
          <h6 className="mb-2">Returns</h6>
          <SDLDataTable
            data={voucher.returns}
            dataKey="id"
            rows={5}
            tableStyle={{ minWidth: "560px" }}
            columns={[
              { field: "id", header: "Return No", body: (r) => (
                <>
                  <div>{r.id}</div>
                  <div className="text-muted small">GRN {r.grn}</div>
                </>
              ) },
              { field: "date", header: "Date" },
              { header: "Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => fmt(r.amount) },
              { header: "Status", body: (r) => <Badge text={r.confirmed ? "Confirmed" : "Not confirmed"} className={r.confirmed ? "bg-success" : "bg-warning"} /> },
              { header: "Debit Note", body: (r) => (r.debitNote ? `${r.debitNote} (${r.debitNoteStatus})` : "-") },
            ]}
          />
        </div>
      )}
      {voucher.qcPending.length > 0 && (
        <div className="col-lg-5">
          <h6 className="mb-2">QC Pending For These GRNs</h6>
          <SDLDataTable
            data={voucher.qcPending}
            dataKey="id"
            rows={5}
            tableStyle={{ minWidth: "380px" }}
            columns={[
              { field: "id", header: "GRN", body: (r) => (
                <>
                  <div>{r.id}</div>
                  <div className="text-muted small">PO {r.po}</div>
                </>
              ) },
              { field: "date", header: "Date" },
              { header: "Total", alignHeader: "right", className: "text-end text-nowrap", body: (r) => fmt(r.total) },
            ]}
          />
        </div>
      )}
    </div>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const PoVoucherBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getPoVoucher's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("grn");
  const [grnView, setGrnView] = useState("");
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getPoVoucher(id), "Unable to load the purchase vouchers.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((n) => n + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the purchase vouchers." });
      setPage((p) => p || { failed: true });
    } finally {
      if (mine === seq.current) setLoadingId("");
    }
  };

  // Picking a record (picker or table) shows it in the form.
  const pickVoucher = (id) => {
    setView("form");
    load(id);
  };

  useEffect(() => {
    load(task?.tranCode || ""); // eslint-disable-line react-hooks/set-state-in-effect
  }, [task?.tranCode]);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the purchase vouchers. Please reload the page.</div>
        </div>
      </>
    );
  }

  const pv = page.voucher || null;
  const readOnly = Boolean(task) || (pv ? !pv.editable : page.access !== "edit");
  const onSaved = (data) => {
    setPage(data);
    setFormKey((n) => n + 1);
  };
  const send = async () => {
    if (busy) return;
    const sure = await confirmAction("Send for authorization?", `Purchase voucher ${pv.id} (${fmt(pv.net)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (!sure) return;
    setBusy(true);
    try {
      const res = await sendPoVoucher(pv.id);
      const data = ok(res, "Unable to send the voucher for authorization.");
      notifySuccess(res.message || "Sent.");
      onSaved(data);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to send the voucher for authorization." });
    } finally {
      setBusy(false);
    }
  };
  const taken = pv ? pv.grns.filter((g) => g.amount !== "").length : 0;
  const adjusted = pv ? pv.adjustments.filter((a) => a.amount !== "").length : 0;

  return (
    <>
      <SetupHeader
        entry={task ? null : entry}
        title={TITLE}
        meta={<VoucherMeta voucher={pv} context={page.context} badges={STATUS_BADGE} />}
        note={
          task
            ? "Purchase vouchers are authorized and posted in the old EPP for now. Please authorize this one there."
            : pv?.confirmed
              ? `Authorized${pv.confDate ? ` on ${pv.confDate}` : ""}. It can't be changed any more.`
              : pv?.status === "T" && !readOnly
                ? "Awaiting authorization. Changing it takes it back to New; send it again afterwards."
                : pv && !pv.editable && page.access === "edit"
                  ? "This voucher can't be changed here (it is of another year)."
                  : null
        }
      >
        {!task && <VoucherPicker value={pv?.id} options={page.vouchers} onPick={pickVoucher} loading={Boolean(loadingId)} disabled={busy} />}
        {!task && <EppViewToggle view={view} onToggle={() => setView(view === "table" ? "form" : "table")} disabled={busy} />}
      </SetupHeader>
      {view === "table" && !task ? (
        <VoucherTable kind="pv" onOpen={pickVoucher} canEdit={page.access === "edit"} context={TITLE} />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!pv && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a voucher to see it.</p>
          ) : (
            <HeaderForm
              key={`${pv?.id || "new"}/${formKey}`}
              page={page}
              voucher={pv}
              readOnly={readOnly}
              busy={busy}
              onSaved={onSaved}
              onNew={task ? null : () => load("")}
              onSend={send}
            />
          )}
        </div>
      </div>
      {pv && (
        <div className="card">
          <div className="card-body">
            <SDLTabsComponent
              tabs={[
                { key: "grn", label: `GRN (${taken})` },
                { key: "adj", label: `Adjustment (${adjusted})` },
              ]}
              selectedTab={tab}
              onTabChange={setTab}
            >
              {tab === "grn" ? (
                <>
                  <GrnTab key={`${pv.id}/g/${formKey}`} voucher={pv} readOnly={readOnly} busy={busy} onSaved={onSaved} onView={setGrnView} />
                  <GrnNotes voucher={pv} />
                </>
              ) : (
                <AdjTab key={`${pv.id}/a/${formKey}`} voucher={pv} readOnly={readOnly} busy={busy} onSaved={onSaved} />
              )}
            </SDLTabsComponent>
          </div>
        </div>
      )}
      {grnView && <GrnModal id={grnView} onClose={() => setGrnView("")} />}
      </>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Voucher > Purchase Voucher (old po_voucher.php): a supplier's bill against its
 * GRNs, less the advances / debit notes it adjusts, plus a rounding. Save the head, take the GRNs,
 * adjust, then Send for Authorization. Authorizing and posting are done in the old EPP; opened
 * from its task, it shows read-only.
 */
const EppPoVoucher = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <PoVoucherBody key={version} entry={entry} task={task} />;
};

export default EppPoVoucher;
