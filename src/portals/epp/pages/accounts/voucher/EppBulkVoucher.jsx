import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  confirmBulkVoucher,
  getBulkVoucher,
  getBulkVoucherAcct,
  saveBulkVoucher,
  saveBulkVoucherDet,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker, VoucherMeta } from "./VoucherHeader";
import VoucherTable from "./VoucherTable";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { money } from "../opbal/opBalUtils";
import { useRemote, withKept } from "./voucherUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Bulk Voucher";
const STATUS_BADGE = { N: "bg-secondary", A: "bg-success" };
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;
/** "1234.50" -> "1234.5" as typed ("" for none). */
const typed = (v) => (v === "" || v == null || !num(v) ? "" : String(num(v)));
const amountError = (value) => {
  const t = String(value ?? "").replace(/,/g, "").trim();
  if (t === "") return "";
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return t.startsWith("-") ? "The amount can't be negative." : "Please enter the amount as a number.";
  if ((t.split(".")[1] || "").length > 2) return "The amount can have at most 2 decimals.";
  return "";
};

/** The head: date, type, remarks, the credit / debit accounts and the groups. `voucher` null = a new one. */
const HeaderForm = ({ page, voucher, readOnly, onSaved, onNew }) => {
  const ctx = page.context;
  const [f, bindForm] = useCoaForm(
    voucher
      ? {
          date: voucher.date, type: voucher.type, remarks1: voucher.remarks1, remarks2: voucher.remarks2, acctCr: voucher.acctCr,
          cctrCr: voucher.cctrCr, acctDr: voucher.acctDr, cctrDr: voucher.cctrDr, groups: voucher.groups,
        }
      : { date: ctx.today, type: "", remarks1: "", remarks2: "", acctCr: "", cctrCr: "", acctDr: "", cctrDr: "", groups: [] },
    (v) => ({
      ...requireFields(v, {
        date: "Please enter the date.",
        type: "Please select the voucher type.",
        remarks1: "Please enter the header remarks.",
        remarks2: "Please enter the details remarks.",
        acctCr: "Please select the credit account.",
        cctrCr: "Please select the credit cost centre.",
        acctDr: "Please select the debit account.",
        cctrDr: "Please select the debit cost centre.",
      }),
      ...(v.groups.length ? {} : { groups: "Please select the groups." }),
      ...(v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)
        ? { date: `The date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.` }
        : {}),
    }),
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const pick = (d) => d.cctrs || [];
  const cr = useRemote(v.acctCr, getBulkVoucherAcct, pick, "cost centres", TITLE);
  const dr = useRemote(v.acctDr, getBulkVoucherAcct, pick, "cost centres", TITLE);
  const cctrs = (side, remote) => {
    const saved = voucher && v[`acct${side}`] === voucher[`acct${side}`];
    const opts = saved && !remote.ready ? page[`cctrs${side}`] || [] : remote.data;
    return saved ? withKept(opts, voucher[`cctr${side}`]) : opts;
  };
  const dropsGroups = voucher && voucher.count > 0 && voucher.groups.some((g) => !v.groups.includes(g));

  const setField = (name, value) => {
    if (value === v[name]) return;
    f.setField(name, value);
    // A new account: its cost centre is picked again (the saved one when going back to it).
    if (name === "acctCr" || name === "acctDr") {
      const side = name.slice(4);
      f.setField(`cctr${side}`, voucher && value === voucher[name] ? voucher[`cctr${side}`] : "");
    }
  };
  const col = "col-lg-3 col-md-6";

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => saveBulkVoucher({ ...values, id: voucher?.id || "" }), onSaved);
      }}
    >
      <VendorGrid
        idPrefix="epp-bv"
        fields={[
          ["date", "Date", "date", null, true, col],
          ["type", "Voucher Type", "select", page.types, true, col],
          ["remarks1", "Header Remarks", "text", null, true, col],
          ["remarks2", "Details Remarks", "text", null, true, col],
          ["acctCr", "A/c Credit", "select", pickable(page.accounts, voucher?.acctCr), true, col],
          ["cctrCr", "Cost Center Credit", "select", cctrs("Cr", cr), true, col, { loading: cr.loading && !(voucher && v.acctCr === voucher.acctCr), disabled: !v.acctCr }],
          ["acctDr", "A/c Debit", "select", pickable(page.accounts, voucher?.acctDr), true, col],
          ["cctrDr", "Cost Center Debit", "select", cctrs("Dr", dr), true, col, { loading: dr.loading && !(voucher && v.acctDr === voucher.acctDr), disabled: !v.acctDr }],
          ["groups", "Group", "multi", page.groups, true, "col-lg-9"],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ remarks1: 100, remarks2: 100 }}
      />
      {dropsGroups && !readOnly && <div className="form-text text-warning mt-1">Saving removes the amounts of the employees of the groups taken out.</div>}
      {(!readOnly || (voucher && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(voucher)} />}
          {voucher && onNew && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** The employees' amounts of a saved bulk voucher, with Save and Confirm. */
const AmountsCard = ({ voucher, readOnly, onSaved }) => {
  const emps = voucher.employees;
  const initial = Object.fromEntries(emps.map((e, i) => [`amt_${i}`, typed(e.amount)]));
  const [f, bindForm] = useCoaForm(
    initial,
    (v) => Object.fromEntries(Object.entries(v).map(([k, val]) => [k, amountError(val)]).filter(([, e]) => e)),
    TITLE,
  );
  const [search, setSearch] = useState("");
  const [showLeft, setShowLeft] = useState(false);
  const [busy, setBusy] = useState(false);
  const v = f.values;
  const dirty = emps.some((_e, i) => (v[`amt_${i}`] || "") !== initial[`amt_${i}`]);
  const total = emps.reduce((s, _e, i) => s + num(v[`amt_${i}`]), 0);
  const withAmount = emps.filter((_e, i) => num(v[`amt_${i}`]) > 0).length;
  const left = emps.filter((e) => !e.active).length;
  const q = search.trim().toLowerCase();
  const rows = emps
    .map((e, i) => ({ ...e, i, value: v[`amt_${i}`] ?? "", error: f.errors[`amt_${i}`] || "" }))
    .filter((r) => (showLeft || r.active || num(r.value) > 0 || r.vouchNo) && (!q || r.name.toLowerCase().includes(q) || r.designation.toLowerCase().includes(q)));
  const badNames = emps.filter((_e, i) => f.errors[`amt_${i}`]).map((e) => e.name);
  const working = busy || f.saving;

  const save = () =>
    f.save(
      (values) => saveBulkVoucherDet(voucher.id, emps.map((e, i) => ({ code: e.code, amount: values[`amt_${i}`] || "" }))),
      onSaved,
    );
  const confirm = async () => {
    if (working) return;
    const sure = await confirmAction(
      "Create the vouchers?",
      `${withAmount} authorized voucher${withAmount === 1 ? "" : "s"} (${money(total)}) will be made and posted, one per employee.`,
      { note: "They are authorized and posted at once, as in the old EPP; the bulk voucher can't be changed afterwards." },
    );
    if (!sure) return;
    setBusy(true);
    try {
      const res = await confirmBulkVoucher(voucher.id);
      const data = ok(res, "Unable to make the vouchers.");
      notifySuccess(res.message || "Vouchers made.");
      onSaved(data);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to make the vouchers." });
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    {
      field: "name",
      header: "Employee Name",
      body: (r) => (
        <>
          {r.name}
          {!r.active ? <span className="text-muted small ms-2">(left)</span> : null}
        </>
      ),
    },
    { field: "designation", header: "Designation", style: { width: "22%" } },
    { field: "group", header: "Group", style: { width: "10%" } },
    {
      header: "Amount",
      alignHeader: "right",
      style: { width: "16%" },
      className: "text-end",
      body: (r) =>
        readOnly ? (
          r.amount ? money(r.amount) : ""
        ) : (
          <>
            <input
              id={`epp-bva-${r.i}`}
              type="text"
              inputMode="decimal"
              aria-label={`Amount of ${r.name}`}
              className={`form-control form-control-sm text-end${r.error ? " is-invalid" : ""}`}
              value={r.value}
              maxLength={16}
              onChange={(event) => f.setField(`amt_${r.i}`, event.target.value)}
              disabled={working}
            />
            {r.error ? <div className="invalid-feedback d-block text-start">{r.error}</div> : null}
          </>
        ),
    },
    { field: "vouchNo", header: "Voucher No", style: { width: "14%" } },
  ];

  return (
    <div className="card">
      <div className="card-body" ref={bindForm}>
        <div className="d-flex flex-wrap gap-3 align-items-center justify-content-between mb-3">
          <h5 className="mb-0">
            Employees ({rows.length})<span className="text-muted fw-normal ms-2 small">{withAmount} with an amount</span>
          </h5>
          <div className="d-flex flex-wrap gap-3 align-items-center">
            {left > 0 && (
              <div className="form-check mb-0">
                <input id="epp-bv-left" type="checkbox" className="form-check-input" checked={showLeft} onChange={(e) => setShowLeft(e.target.checked)} />
                <label className="form-check-label" htmlFor="epp-bv-left">
                  Show employees who left ({left})
                </label>
              </div>
            )}
            <input
              type="search"
              className="form-control form-control-sm"
              style={{ width: "220px" }}
              placeholder="Search name or designation"
              aria-label="Search employees"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <SDLDataTable
          data={rows}
          columns={columns}
          dataKey="code"
          rows={50}
          tableStyle={{ minWidth: "800px" }}
          emptyMessage={emps.length ? "No employees match." : "The groups chosen have no employees."}
        />
        {badNames.length > 0 && (
          <div className="invalid-feedback d-block">
            Please correct the amounts of {badNames.slice(0, 5).join(", ")}
            {badNames.length > 5 ? ` and ${badNames.length - 5} more` : ""}.
          </div>
        )}
        <div className="epp-jv-totals">
          <div>
            <span className="text-muted">Total</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
        {!readOnly && (
          <div className="d-flex flex-column align-items-center gap-1 mt-3">
            <div className="d-flex flex-wrap gap-2 justify-content-center">
              <SaveButton type="button" onClick={save} isSubmitting={f.saving} disabled={busy}>
                Save Amounts
              </SaveButton>
              <button type="button" className="btn btn-success" onClick={confirm} disabled={working || dirty || !voucher.canConfirm}>
                {busy ? "Processing..." : "Confirm"}
              </button>
            </div>
            {dirty ? (
              <div className="form-text">Save the amounts before confirming.</div>
            ) : !voucher.canConfirm ? (
              <div className="form-text">Enter and save at least one amount to confirm.</div>
            ) : (
              <div className="form-text">Confirm makes an authorized, posted voucher for each employee with an amount.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/** The page for one EPP year and site (remounted when they are changed). */
const BulkBody = ({ entry }) => {
  const [page, setPage] = useState(null);
  const [loadingId, setLoadingId] = useState("");
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getBulkVoucher(id), "Unable to load the bulk vouchers.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((k) => k + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the bulk vouchers." });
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
    load(""); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the bulk vouchers. Please reload the page.</div>
        </div>
      </>
    );
  }
  const voucher = page.voucher || null;
  const readOnly = voucher ? !voucher.editable : page.access !== "edit";
  const onSaved = (data) => {
    setPage(data);
    setFormKey((k) => k + 1);
  };

  return (
    <>
      <SetupHeader
        entry={entry}
        title={TITLE}
        meta={<VoucherMeta voucher={voucher} context={page.context} badges={STATUS_BADGE} label="Bulk Voucher" />}
        note={voucher?.status === "A" ? "Authorized: its vouchers are made and posted. It can't be changed any more." : null}
      >
        <VoucherPicker value={voucher?.id} options={page.vouchers} onPick={pickVoucher} loading={Boolean(loadingId)} placeholder="Open a bulk voucher" />
        <EppViewToggle view={view} onToggle={() => setView(view === "table" ? "form" : "table")} disabled={Boolean(loadingId)} />
      </SetupHeader>
      {view === "table" ? (
        <VoucherTable kind="bv" onOpen={pickVoucher} canEdit={page.access === "edit"} context={TITLE} />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!voucher && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a bulk voucher to see it.</p>
          ) : (
            <HeaderForm key={`${voucher?.id || "new"}/${formKey}`} page={page} voucher={voucher} readOnly={readOnly} onSaved={onSaved} onNew={() => load("")} />
          )}
        </div>
      </div>
      {voucher && <AmountsCard key={`${voucher.id}/${formKey}`} voucher={voucher} readOnly={readOnly} onSaved={onSaved} />}
      </>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Voucher > Bulk Voucher (old misc_voucher_bulk.php): one amount per employee of
 * some payroll groups. Save the head (date, Advance / Misc Voucher, accounts, groups), enter and
 * save the amounts, then Confirm: an authorized, posted voucher per employee, as the old page.
 */
const EppBulkVoucher = ({ entry }) => {
  const version = useEppContextVersion();
  return <BulkBody key={version} entry={entry} />;
};

export default EppBulkVoucher;
