import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import Badge from "../../../../../shared/components/Badge";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { EPP_HOME } from "../../../menu/eppMenuData";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  deleteMiscLine,
  getMisc,
  getMiscAcct,
  getMiscParties,
  getMiscParty,
  getMiscTax,
  openMiscDoc,
  openMiscPrint,
  saveMisc,
  saveMiscAdj,
  saveMiscLine,
  sendMisc,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { codeText, isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const KINDS = {
  MV: { title: "Miscellaneous Voucher", short: "misc. voucher", lines: "expense lines" },
  AV: { title: "Advance Voucher", short: "advance voucher", lines: "lines" },
};
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", Y: "bg-success" };
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;

/** Options from the server for a key (parties of a type, a party's defaults, an account's cost centres...). */
const useRemote = (key, load, pick, context, title) => {
  const [state, setState] = useState({ key: "", data: null });
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    load(key)
      .then((res) => active && setState({ key, data: pick(ok(res, `Unable to load the ${context}.`)) }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: title, fallback: `Unable to load the ${context}.` });
        setState({ key, data: pick({}) });
      });
    return () => {
      active = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- load / pick are fixed per use
  if (!key) return { data: pick({}), loading: false, ready: false };
  return { data: state.key === key ? state.data : pick({}), loading: state.key !== key, ready: state.key === key };
};

/** Options with the row's own value added when it isn't listed (e.g. no longer active). */
const withKept = (options, value, label) =>
  value && !options.some((o) => o.value === value) ? [...options, { value, label: label || value }] : options;

/** "2026-12-04" + 45 days -> "2027-01-18" ("" when either is missing). */
const addDays = (iso, days) => {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + (Number(days) || 0));
  return d.toISOString().slice(0, 10);
};

/** Adds or changes a line: `row` null = new. The tax is worked out by the server as the amount / environment change. */
const LineModal = ({ kind, voucher, page, row, onSaved, onClose }) => {
  const k = KINDS[kind];
  const [f, bindForm] = useCoaForm(
    row
      ? { acct: row.acct, cctr: row.cctr, anal: row.anal || "", amount: amountInput(row.amount), env: row.env || "", hsn: row.hsn, remarks: row.remarks }
      : { acct: "", cctr: "", anal: "", amount: "", env: "", hsn: "", remarks: "" },
    (v) => {
      const e = {
        ...requireFields(v, {
          acct: "Please select the account.",
          cctr: "Please select the cost centre.",
          amount: "Please enter the amount.",
        }),
        ...amountErrors(v, { amount: "amount" }, { negative: ["amount"] }),
      };
      if (!e.amount && num(v.amount) === 0) e.amount = "The amount can't be zero.";
      return e;
    },
    k.title,
  );
  const v = f.values;
  const acct = useRemote(v.acct, (a) => getMiscAcct(kind, a), (d) => ({ cctrs: d.cctrs || [], analyses: d.analyses || [] }), "cost centres", k.title);
  const sameAcct = row && v.acct === row.acct;
  const cctrOptions = sameAcct ? withKept(acct.data.cctrs, row.cctr, codeText(row.cctr, row.cctrName)) : acct.data.cctrs;
  const analOptions = sameAcct ? withKept(acct.data.analyses, row.anal, row.analName) : acct.data.analyses;
  const envOptions = withKept(page.taxEnvs, row?.env, row?.envName);

  // The tax of the amount typed: asked shortly after the typing stops (only for a valid, non-zero amount).
  const amountOk = !Object.keys(amountErrors(v, { amount: "amount" }, { negative: ["amount"] })).length && num(v.amount) !== 0;
  const [taxKey, setTaxKey] = useState("");
  useEffect(() => {
    const next = v.env && amountOk ? `${v.env}|${num(v.amount).toFixed(2)}` : "";
    const t = setTimeout(() => setTaxKey(next), 400);
    return () => clearTimeout(t);
  }, [v.env, v.amount, amountOk]);
  const tax = useRemote(
    taxKey,
    (key) => {
      const [env, amount] = key.split("|");
      return getMiscTax(kind, voucher.id, env, amount);
    },
    (d) => d.tax ?? "0.00",
    "tax",
    k.title,
  );
  const pendingTax = v.env && amountOk && (tax.loading || taxKey !== `${v.env}|${num(v.amount).toFixed(2)}`);
  const taxAmt = v.env && amountOk ? num(tax.data) : 0;

  const setField = (name, value) => {
    if (name === "acct" && value === v.acct) return;
    f.setField(name, value);
    // Another account: its cost centre and analysis are picked again (the row's when going back to its own).
    if (name === "acct") {
      f.setField("cctr", row && value === row.acct ? row.cctr : "");
      f.setField("anal", row && value === row.acct ? row.anal || "" : "");
    }
  };

  return (
    <EppModal
      title={row ? "Change Line" : "Add Line"}
      subtitle={`${k.title} ${voucher.id}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() => f.save((values) => saveMiscLine(kind, { ...values, tranId: voucher.id, id: row?.id || "" }), onSaved)}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-mvl"
          fields={[
            ["acct", "A/C", "select", pickable(page.lineAccounts, row?.acct), true, "col-md-7"],
            ["cctr", "Cost Center", "select", cctrOptions, true, "col-md-5", { loading: acct.loading, disabled: !v.acct }],
            ["anal", "Analysis", "select", analOptions, false, "col-md-5", { loading: acct.loading, disabled: !v.acct }],
            ["amount", "Amount", "text", null, true, "col-md-3 col-6"],
            ["hsn", "HSN No", "text", null, false, "col-md-4 col-6"],
            ["env", "Tax Environment", "select", envOptions, false, "col-12"],
            ["remarks", "Remarks", "text", null, false, "col-12"],
          ]}
          values={v}
          setField={setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ amount: 18, hsn: 50, remarks: 60 }}
        />
        <div className="epp-jv-totals mt-3">
          <div>
            <span className="text-muted">Amount</span>
            <strong>{money(amountOk ? num(v.amount) : 0)}</strong>
          </div>
          <div>
            <span className="text-muted">Tax</span>
            <strong>{pendingTax ? "..." : money(taxAmt)}</strong>
          </div>
          <div>
            <span className="text-muted">Net</span>
            <strong>{pendingTax ? "..." : money((amountOk ? num(v.amount) : 0) + taxAmt)}</strong>
          </div>
        </div>
        <div className="form-text">The amount may be negative (a deduction). The tax is worked out again when the line is saved.</div>
      </div>
    </EppModal>
  );
};

/** The voucher's header: party, bill, account, credit term, documents. `voucher` null = a new voucher. */
const HeaderForm = ({ kind, page, voucher, readOnly, onSaved, onNew }) => {
  const k = KINDS[kind];
  const ctx = page.context;
  const isMv = kind === "MV";
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const [f, bindForm] = useCoaForm(
    voucher
      ? {
          date: voucher.date, type: voucher.type, code: voucher.code, billNo: voucher.billNo, billDate: voucher.billDate, acct: voucher.acct,
          cctr: voucher.cctr, crTerm: voucher.crTerm, dueOn: voucher.dueOn || "B", submitDate: voucher.submitDate, submitBy: voucher.submitBy,
          remarks: voucher.remarks,
        }
      : { date: ctx.today, type: "", code: "", billNo: "", billDate: "", acct: "", cctr: "", crTerm: "", dueOn: "B", submitDate: "", submitBy: "", remarks: "" },
    (v) => ({
      ...requireFields(v, {
        date: "Please enter the voucher date.",
        type: "Please select the sundry type.",
        code: "Please select the sundry name.",
        acct: "Please select the account.",
        cctr: "Please select the cost centre.",
        crTerm: "Please select the credit term.",
        submitDate: "Please enter the document submitted date.",
        ...(isMv ? { dueOn: "Please select what the due date counts from." } : {}),
      }),
      ...(isMv && v.dueOn === "B" && !v.billDate ? { billDate: "Please enter the bill date: the due date counts from it." } : {}),
      ...(v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)
        ? { date: `The voucher date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.` }
        : {}),
    }),
    k.title,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const own = (name) => voucher && v.type === voucher.type && (name === "type" || v.code === voucher.code);

  const parties = useRemote(v.type, (t) => getMiscParties(kind, t), (d) => d.parties || [], "parties", k.title);
  const partyKey = v.type && v.code ? `${v.type}|${v.code}` : "";
  const party = useRemote(
    partyKey,
    (key) => getMiscParty(kind, ...key.split("|")),
    (d) => ({ info: d.info || null, accounts: d.accounts || [] }),
    "party's details",
    k.title,
  );
  const acct = useRemote(v.acct, (a) => getMiscAcct(kind, a), (d) => d.cctrs || [], "cost centres", k.title);

  // A party picked here: its account, cost centre and credit term are filled in once its details arrive.
  const defaultsFor = useRef("");
  useEffect(() => {
    if (!party.ready || defaultsFor.current !== partyKey) return;
    defaultsFor.current = "";
    const info = party.data.info || {};
    if (info.acct) f.setField("acct", info.acct);
    f.setField("cctr", info.cctr || "");
    if (info.crTerm) f.setField("crTerm", info.crTerm);
  }, [party.ready, partyKey]); // eslint-disable-line react-hooks/exhaustive-deps -- f.setField is stable enough here

  const partyOptions = own("type") ? withKept(parties.data, voucher.code, voucher.party) : parties.data;
  const accounts = partyKey ? party.data.accounts : page.accounts || [];
  const acctOptions = own("code") ? withKept(accounts, voucher.acct) : accounts;
  const cctrOptions = own("code") && v.acct === voucher.acct ? withKept(acct.data, voucher.cctr) : acct.data;
  const termOptions = pickable(page.creditTerms, voucher?.crTerm);
  const term = page.creditTerms.find((t) => t.value === v.crTerm);
  const dueDate = isMv && term ? addDays(v.dueOn === "T" ? v.date : v.billDate, term.days) : "";

  const setField = (name, value) => {
    if ((name === "type" || name === "code" || name === "acct") && value === v[name]) return;
    f.setField(name, value);
    if (name === "type") {
      const back = voucher && value === voucher.type;
      f.setField("code", back ? voucher.code : "");
      f.setField("acct", back ? voucher.acct : "");
      f.setField("cctr", back ? voucher.cctr : "");
    }
    if (name === "code") {
      const back = voucher && v.type === voucher.type && value === voucher.code;
      f.setField("acct", back ? voucher.acct : "");
      f.setField("cctr", back ? voucher.cctr : "");
      defaultsFor.current = back || !value ? "" : `${v.type}|${value}`;
    }
    if (name === "acct") f.setField("cctr", voucher && value === voucher.acct && own("code") ? voucher.cctr : "");
  };

  const info = party.data.info;
  const openDoc = () => openMiscDoc(kind, voucher.id).catch((error) => handleError(error, { context: k.title, fallback: "Unable to open the document." }));
  const partyChanged = voucher && (v.type !== voucher.type || v.code !== voucher.code) && (voucher.advances || []).some((a) => num(a.amount));

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save(
          (values) => saveMisc(kind, { ...values, dueOn: isMv ? values.dueOn : "", id: voucher?.id || "" }, file),
          (data) => {
            setFile(null);
            if (fileRef.current) fileRef.current.value = "";
            onSaved(data);
          },
        );
      }}
    >
      <VendorGrid
        idPrefix="epp-mv"
        fields={[
          ["date", "Date", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["type", "Sundry Type", "select", page.sundryTypes, true, "col-lg-3 col-md-4 col-sm-6"],
          ["code", "Sundry Name", "select", partyOptions, true, "col-lg-6 col-md-4", { loading: parties.loading, disabled: !v.type }],
          ["billNo", "Bill No", "text", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["billDate", "Bill Date", "date", null, isMv && v.dueOn === "B", "col-lg-3 col-md-4 col-sm-6"],
          ["acct", "A/C", "select", acctOptions, true, "col-lg-6 col-md-4", { loading: party.loading, disabled: !v.code }],
          ["cctr", "Cost Center", "select", cctrOptions, true, "col-lg-3 col-md-4 col-sm-6", { loading: acct.loading, disabled: !v.acct }],
          ["crTerm", "Credit Term", "select", termOptions, true, "col-lg-3 col-md-4 col-sm-6"],
          ...(isMv ? [["dueOn", "Due Date On", "select", page.dueOn, true, "col-lg-3 col-md-4 col-sm-6"]] : []),
          ["submitDate", "Document Submitted On", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["submitBy", "Document Submitted By", "select", pickable(page.employees, voucher?.submitBy), false, "col-lg-3 col-md-4 col-sm-6"],
          ["remarks", "Remarks", "text", null, false, isMv ? "col-lg-9" : "col-lg-12"],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ billNo: 30, remarks: 60 }}
      />
      <div className="epp-mv-facts mt-3">
        {isMv && (
          <div>
            <span className="text-muted">Due Date</span>
            <strong>{dueDate ? isoText(dueDate) : "-"}</strong>
          </div>
        )}
        {info && (
          <div>
            <span className="text-muted">Total Payment Till Date</span>
            <strong>{money(info.paidTillDate)}</strong>
          </div>
        )}
        {info?.msme && (
          <div>
            <span className="text-muted">MSME No</span>
            <strong>{info.msme}</strong>
          </div>
        )}
        {voucher && (
          <>
            <div>
              <span className="text-muted">Amount</span>
              <strong>{money(voucher.tot)}</strong>
            </div>
            <div>
              <span className="text-muted">Tax</span>
              <strong>{money(voucher.tax)}</strong>
            </div>
            <div>
              <span className="text-muted">Net</span>
              <strong>{money(voucher.net)}</strong>
            </div>
          </>
        )}
      </div>
      {partyChanged && !readOnly && (
        <div className="form-text text-warning">Another party: saving clears the advances this voucher adjusts.</div>
      )}
      <div className="row g-3 mt-0">
        <div className="col-lg-6">
          <label className="form-label d-block" htmlFor={readOnly ? undefined : "epp-mv-document"}>
            Document
          </label>
          {!readOnly && (
            <input
              id="epp-mv-document"
              ref={fileRef}
              type="file"
              accept={DOC_ACCEPT}
              className={`form-control${f.errors.document ? " is-invalid" : ""}`}
              onChange={(event) => {
                setFile(event.target.files?.[0] || null);
                f.setErrors((prev) => ({ ...prev, document: "" }));
              }}
              disabled={disabled}
            />
          )}
          {f.errors.document && <div className="invalid-feedback d-block">{f.errors.document}</div>}
          {voucher?.hasDoc && (
            <button type="button" className="btn btn-link btn-sm p-0 mt-1" onClick={openDoc}>
              <i className="ti ti-file-download me-1" />
              View {voucher.docName || "the document"}
            </button>
          )}
          {voucher?.docSaved && !voucher.hasDoc && (
            <div className="form-text">{voucher.docName ? `${voucher.docName}: attached` : "Attached"} in the old EPP; it opens there.</div>
          )}
          {!readOnly && <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB{voucher?.docSaved ? ". A new one replaces it." : "."}</div>}
          {readOnly && !voucher?.docSaved && <div className="form-text">No document.</div>}
        </div>
      </div>
      {!readOnly && (
        <div className="d-flex gap-2 justify-content-center mt-3">
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(voucher)} />
          {voucher && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** A misc. voucher's adjustment of the party's advances (BCS_MISC_VOUCHER_ADJ). */
const AdvanceCard = ({ voucher, readOnly, onSaved }) => {
  const rows = voucher.advances || [];
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(rows.map((a) => [`adj_${a.payId}`, amountInput(a.amount)])),
    (v) => {
      const e = {};
      rows.forEach((a) => {
        const name = `adj_${a.payId}`;
        const bad = amountErrors(v, { [name]: "amount" })[name];
        if (bad) e[name] = bad;
        else if (num(v[name]) > num(a.max)) e[name] = `At most ${money(a.max)} is left to adjust on this advance.`;
      });
      const total = rows.reduce((s, a) => s + num(v[`adj_${a.payId}`]), 0);
      if (!Object.keys(e).length && total > num(voucher.net) + 0.001) {
        e.adjTotal = `The advances adjusted (${money(total)}) can't be more than the voucher's net amount (${money(voucher.net)}).`;
      }
      return e;
    },
    KINDS.MV.title,
  );
  const total = rows.reduce((s, a) => s + num(f.values[`adj_${a.payId}`]), 0);
  // The table redraws its cells only when its rows change: the amounts typed and their errors go in them.
  const tableRows = rows.map((a) => {
    const name = `adj_${a.payId}`;
    return { ...a, name, typed: f.values[name] ?? "", error: f.errors[name] || "" };
  });

  const columns = [
    {
      field: "advNo",
      header: "Advance",
      body: (a) => (
        <>
          <div>{a.advNo}</div>
          <div className="text-muted small">{a.date}</div>
        </>
      ),
    },
    {
      field: "billNo",
      header: "Bill",
      body: (a) => (
        <>
          <div>{a.billNo || "-"}</div>
          {a.billDate && <div className="text-muted small">{a.billDate}</div>}
        </>
      ),
    },
    { header: "Advance Amount", alignHeader: "right", className: "text-end text-nowrap", body: (a) => money(a.tot) },
    { header: readOnly ? "Adjusted" : "Adjusted Elsewhere", alignHeader: "right", className: "text-end text-nowrap", body: (a) => money(a.adjusted) },
    { header: "Left", alignHeader: "right", className: "text-end text-nowrap", body: (a) => money(a.max) },
    {
      header: "Adjust Now",
      alignHeader: "right",
      style: { width: "170px" },
      body: (a) => {
        if (readOnly) return <div className="text-end">{money(a.amount)}</div>;
        return (
          <>
            <input
              id={`epp-mva-${a.payId}`}
              aria-label={`Amount to adjust on advance ${a.advNo}`}
              inputMode="decimal"
              maxLength={16}
              className={`form-control form-control-sm text-end${a.error ? " is-invalid" : ""}`}
              value={a.typed}
              onChange={(event) => {
                f.setField(a.name, event.target.value);
                f.setErrors((prev) => ({ ...prev, adjTotal: "" }));
              }}
              disabled={f.saving}
            />
            {a.error && <div className="invalid-feedback d-block">{a.error}</div>}
          </>
        );
      },
    },
  ];

  return (
    <div className="card">
      <div className="card-body" ref={bindForm}>
        <h5 className="mb-3">Advance Adjustment ({rows.length})</h5>
        <SDLDataTable data={tableRows} columns={columns} dataKey="payId" rows={10} tableStyle={{ minWidth: "760px" }} emptyMessage="No advances." />
        <div className="d-flex flex-wrap gap-3 align-items-center justify-content-between mt-3">
          <div>
            <span className="text-muted me-2">Total adjusted</span>
            <strong>{money(total)}</strong>
            <span className="text-muted ms-2">of net {money(voucher.net)}</span>
            {f.errors.adjTotal && <div className="text-danger small mt-1">{f.errors.adjTotal}</div>}
          </div>
          {!readOnly && (
            <SaveButton
              type="button"
              isSubmitting={f.saving}
              onClick={() =>
                f.save((v) => saveMiscAdj(voucher.id, rows.map((a) => ({ payId: a.payId, amount: v[`adj_${a.payId}`] || "" }))), onSaved)
              }
            >
              Save Adjustment
            </SaveButton>
          )}
        </div>
      </div>
    </div>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const MiscBody = ({ kind, entry, task }) => {
  const k = KINDS[kind];
  const [page, setPage] = useState(null); // getMisc's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [line, setLine] = useState(null); // null | "new" | row
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getMisc(kind, id), `Unable to load the ${k.short}s.`);
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((n) => n + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: k.title, fallback: `Unable to load the ${k.short}s.` });
      setPage((p) => p || { failed: true });
    } finally {
      if (mine === seq.current) setLoadingId("");
    }
  };

  useEffect(() => {
    load(task?.tranCode || ""); // eslint-disable-line react-hooks/set-state-in-effect
  }, [task?.tranCode]); // eslint-disable-line react-hooks/exhaustive-deps -- load is per render

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={k.title} menu="Voucher" />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the {k.short}s. Please reload the page.</div>
        </div>
      </>
    );
  }

  const voucher = page.voucher || null;
  const readOnly = Boolean(task) || (voucher ? !voucher.editable : page.access !== "edit");
  const lines = voucher?.lines || [];

  const onSaved = (data) => {
    setPage(data);
    setFormKey((n) => n + 1);
  };

  const act = async (run, fallback) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await run();
      const data = ok(res, fallback);
      notifySuccess(res.message || "Saved.");
      onSaved(data);
    } catch (error) {
      handleError(error, { context: k.title, fallback });
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const sure = await confirmAction("Send for authorization?", `${k.title} ${voucher.id} (net ${money(voucher.net)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (sure) act(() => sendMisc(kind, voucher.id), "Unable to send the voucher for authorization.");
  };

  const removeLine = async (row) => {
    const adj = kind === "MV" && num(voucher.adjTotal) ? " The advance adjustment is cleared too." : "";
    const sure = await confirmAction("Remove this line?", `${codeText(row.acct, row.acctName)}: ${money(row.net)}.${adj}`);
    if (sure) act(() => deleteMiscLine(kind, voucher.id, row.id), "Unable to remove the line.");
  };

  const print = () => openMiscPrint(kind, voucher.id).catch((error) => handleError(error, { context: k.title, fallback: "Unable to make the print." }));

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    {
      field: "acct",
      header: "A/C",
      body: (r) => (
        <>
          <div>{codeText(r.acct, r.acctName)}</div>
          {r.remarks && <div className="text-muted small">{r.remarks}</div>}
        </>
      ),
    },
    {
      field: "cctr",
      header: "Cost Center",
      style: { width: "14%" },
      body: (r) => (
        <>
          <div>{codeText(r.cctr, r.cctrName)}</div>
          {r.anal && <div className="text-muted small">{r.analName || r.anal}</div>}
        </>
      ),
    },
    {
      field: "env",
      header: "Tax Environment",
      style: { width: "20%" },
      body: (r) => (
        <>
          <div>{r.env ? r.envName || r.env : "-"}</div>
          {r.hsn && <div className="text-muted small">HSN {r.hsn}</div>}
        </>
      ),
    },
    { header: "Amount", alignHeader: "right", style: { width: "11%" }, className: "text-end text-nowrap", body: (r) => money(r.amount) },
    { header: "Tax", alignHeader: "right", style: { width: "10%" }, className: "text-end text-nowrap", body: (r) => money(r.tax) },
    { header: "Net", alignHeader: "right", style: { width: "11%" }, className: "text-end text-nowrap", body: (r) => money(r.net) },
    ...(readOnly
      ? []
      : [
          {
            header: "",
            style: { width: "90px" },
            body: (r) => (
              <SDLActionButtons
                row={r}
                actions={[
                  { key: "edit", label: "Change this line", onClick: (row) => setLine(row) },
                  { key: "delete", label: "Remove this line", onClick: removeLine },
                ]}
              />
            ),
          },
        ]),
  ];

  return (
    <>
      {task ? (
        <div className="page-header">
          <div className="page-title">
            <h4>{k.title}</h4>
          </div>
          <BreadcrumbNav items={[{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || k.title }]} />
        </div>
      ) : (
        <SetupHeader entry={entry} title={k.title} menu="Voucher" />
      )}
      {task && (
        <div className="alert alert-info d-flex gap-2 align-items-start">
          <i className="ti ti-info-circle mt-1" />
          <div>{k.title}s are authorized and posted in the old EPP for now. Please authorize this one there.</div>
        </div>
      )}
      <div className="card">
        <div className="card-body">
          <div className="d-flex flex-wrap gap-2 align-items-start justify-content-between mb-3">
            <h5 className="mb-0">
              {voucher ? `Voucher ${voucher.id}` : `New ${k.title}`}
              <span className="text-muted fw-normal ms-2 small">
                {page.context.year} · Site {page.context.site}
              </span>
              {voucher && <Badge text={voucher.statusText} className={`ms-2 ${STATUS_BADGE[voucher.status] || "bg-secondary"}`} />}
            </h5>
            {!task && (
              <div className="d-flex flex-wrap gap-2 align-items-end epp-jv-pick">
                <div className="flex-grow-1">
                  <VendorGrid
                    idPrefix="epp-mv-pick"
                    fields={[["id", "Open a voucher", "select", page.vouchers, false, "col-12", { loading: Boolean(loadingId) }]]}
                    values={{ id: voucher?.id || "" }}
                    setField={(_n, value) => load(value || "")}
                    errors={{}}
                    disabled={busy}
                  />
                </div>
                {voucher && page.access === "edit" && (
                  <button type="button" className="btn btn-outline-primary" onClick={() => load("")} disabled={busy || Boolean(loadingId)}>
                    <i className="ti ti-plus me-1" />
                    New Voucher
                  </button>
                )}
              </div>
            )}
          </div>
          {voucher?.confirmed && (
            <p className="text-muted small mb-3">
              Authorized{voucher.confDate ? ` on ${voucher.confDate}` : ""}. It can&apos;t be changed any more.
            </p>
          )}
          {voucher && !voucher.confirmed && voucher.status === "T" && !readOnly && (
            <p className="text-muted small mb-3">Awaiting authorization. Changing it takes it back to New; send it again afterwards.</p>
          )}
          {voucher && !voucher.editable && !voucher.confirmed && !task && (
            <p className="text-muted small mb-3">This voucher is of another year; it can&apos;t be changed here.</p>
          )}
          {!voucher && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a voucher to see it.</p>
          ) : (
            <HeaderForm
              key={`${voucher?.id || "new"}/${formKey}`}
              kind={kind}
              page={page}
              voucher={voucher}
              readOnly={readOnly}
              onSaved={onSaved}
              onNew={() => load("")}
            />
          )}
          {voucher?.confirmed && (
            <div className="d-flex justify-content-center mt-3">
              <button type="button" className="btn btn-outline-primary" onClick={print}>
                <i className="ti ti-printer me-1" />
                Print
              </button>
            </div>
          )}
        </div>
      </div>

      {voucher && (
        <div className="card">
          <div className="card-body">
            <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
              <h5 className="mb-0">Lines ({lines.length})</h5>
              {!readOnly && (
                <button type="button" className="btn btn-primary" onClick={() => setLine("new")} disabled={busy}>
                  <i className="ti ti-plus me-1" />
                  Add Line
                </button>
              )}
            </div>
            <SDLDataTable
              data={lines}
              columns={columns}
              dataKey="id"
              rows={25}
              tableStyle={{ minWidth: "900px" }}
              emptyMessage={readOnly ? "No lines." : `No lines yet. Add the voucher's ${k.lines}.`}
            />
            <div className="epp-jv-totals">
              <div>
                <span className="text-muted">Amount</span>
                <strong>{money(voucher.tot)}</strong>
              </div>
              <div>
                <span className="text-muted">Tax</span>
                <strong>{money(voucher.tax)}</strong>
              </div>
              <div>
                <span className="text-muted">Net</span>
                <strong>{money(voucher.net)}</strong>
              </div>
            </div>
            {!readOnly && voucher.status !== "T" && (
              <div className="d-flex flex-column align-items-center gap-1 mt-3">
                <button type="button" className="btn btn-warning" onClick={send} disabled={busy || !voucher.canSend}>
                  {busy ? "Processing..." : "Send for Authorization"}
                </button>
                {!voucher.canSend && <div className="form-text">Add the lines (with a net amount that isn&apos;t zero) to send it.</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {kind === "MV" && voucher && (voucher.advances || []).length > 0 && (
        <AdvanceCard key={`adj/${voucher.id}/${formKey}`} voucher={voucher} readOnly={readOnly} onSaved={onSaved} />
      )}

      {line && voucher && (
        <LineModal
          kind={kind}
          voucher={voucher}
          page={page}
          row={line === "new" ? null : line}
          onClose={() => setLine(null)}
          onSaved={(data) => {
            onSaved(data);
            setLine(null);
          }}
        />
      )}
    </>
  );
};

/*
 * EPP > Accounts > Voucher > Miscellaneous Voucher (old misc_voucher.php) and Advance Voucher (old
 * misc_voucher_adv.php): a site's vouchers of the EPP year. Save the party, bill, account and
 * credit term (and a document), add the lines (tax worked out from the tax environment), adjust
 * the party's advances (misc. voucher), then Send for Authorization. Authorizing and posting are
 * done in the old EPP; opened from its task, the voucher shows read-only.
 */
const MiscPage = ({ kind, entry, task }) => {
  const version = useEppContextVersion();
  return <MiscBody key={version} kind={kind} entry={entry} task={task} />;
};

const EppMiscVoucher = (props) => <MiscPage kind="MV" {...props} />;
export const EppAdvanceVoucher = (props) => <MiscPage kind="AV" {...props} />;

export default EppMiscVoucher;
