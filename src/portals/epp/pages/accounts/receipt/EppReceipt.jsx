import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import PrintButton from "../../../../../shared/components/buttons/PrintButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import {
  getReceipt,
  getReceiptBills,
  getReceiptCctrs,
  getReceiptCustRefs,
  getReceiptTask,
  printReceipt,
  receiptAction,
  searchReceiptCustomers,
} from "../../../services/eppReceiptService";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppModal from "../../../components/common/EppModal";
import EppTabs from "../../../components/common/EppTabs";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import RcpBillTable, { RcpErrorList, RcpLinesTable } from "./RcpBillTable";
import { AMOUNT_RE, money, num, tickedTotal } from "./receiptUtils";
import "./receipt.css";

const TITLE = "Receipt";
const LISTS = {
  modes: [],
  banks: [],
  accounts: [],
  analysis: [],
  divisions: [],
  custBanks: [],
  cheques: [],
  cctrs: [],
};
const FAILED = { failed: true, list: [], receipt: null, lines: { rows: [] }, ...LISTS };
const EMPTY = {
  date: "",
  cust: "",
  mode: "",
  custBank: "",
  bank: "",
  acct: "",
  cctr: "",
  refNo: "",
  refDate: "",
  amount: "",
  anal: "",
  divsn: "",
  remarks: "",
  rndAcct: "",
  rnd: "",
};
const RND_RE = /^-?\d{0,6}(\.\d{0,2})?$/;
const STATUS_BADGE = { N: "bg-secondary", T: "bg-info", C: "bg-success" };
const formOf = (r, rndAcct) =>
  r
    ? { ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k] ?? ""])), rndAcct: r.rndAcct || rndAcct || "" }
    : EMPTY;
// A select's options with the chosen value kept (typed in, or no longer in the list).
const withValue = (opts, v) => (v && !opts.some((o) => o.value === v) ? [{ value: v, label: v }, ...opts] : opts);
const typed = (max) => async (text) => {
  const v = text.trim().toUpperCase().slice(0, max);
  return v ? { value: v, label: v } : null;
};

/*
 * EPP > Accounts > Receipt > Receipt (old receipt.php): a customer's receipt (series RV). Save it, tick the bills it
 * settles (Bill Details), then Send For Authorization. Authorizing (and posting) stays in the old EPP; its "receipt"
 * task opens this page read-only. Print once authorized.
 */
const EppReceipt = ({ entry, task }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getReceipt response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [custOpts, setCustOpts] = useState([]);
  const [refs, setRefs] = useState({ custBanks: [], cheques: [] });
  const [cctrs, setCctrs] = useState([]);
  const [busy, setBusy] = useState(""); // "" | load | save | send | print | bills
  const [bills, setBills] = useState(null); // Bill Details: { dr, cr, ticks: { key: amount }, tab, errors }
  const seq = useRef(0);
  const timers = useRef({});

  const show = (next) => {
    setData(next);
    setForm(formOf(next.receipt, next.rndAcct));
    setErrors({});
    setRefs({ custBanks: next.custBanks || [], cheques: next.cheques || [] });
    setCctrs(next.cctrs || []);
    setCustOpts(
      next.receipt?.cust ? [{ value: next.receipt.cust, label: next.receipt.custText || next.receipt.cust }] : [],
    );
    timers.current.custValue = next.receipt?.cust || "";
    if (!taskMode) findCust("");
  };

  // The customer picker's matches for what is typed (the chosen one kept).
  function findCust(q) {
    clearTimeout(timers.current.cust);
    timers.current.cust = setTimeout(
      () => {
        const mine = (timers.current.custSeq || 0) + 1;
        timers.current.custSeq = mine;
        searchReceiptCustomers(q)
          .then((res) => {
            if (mine !== timers.current.custSeq || !res?.status) return;
            setCustOpts((p) => {
              const found = res.data || [];
              const chosen = p.filter(
                (o) => o.value === timers.current.custValue && !found.some((f) => f.value === o.value),
              );
              return [...chosen, ...found];
            });
          })
          .catch(() => {});
      },
      q ? 300 : 0,
    );
  }

  useEffect(() => {
    const mine = ++seq.current;
    (taskMode ? getReceiptTask(task.id) : getReceipt())
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the receipts.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the receipts." });
        setData(FAILED);
      });
  }, [taskMode, task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (what, call, fallback, { quiet = false } = {}) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return false;
      show(next);
      if (!quiet) notifySuccess(res.message || "Saved.");
      return true;
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return false;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const rcp = data?.receipt || null;
  const lines = data?.lines?.rows || [];
  const editable = !taskMode && Boolean(data?.canEdit) && !data?.failed;

  const open = (id) => {
    if (busy) return;
    run("load", () => getReceipt(id), "Unable to load the receipt.", { quiet: true }).then(
      (done) => done && id && setView("form"),
    );
  };

  const loadCctrs = (acct) => {
    const mine = (timers.current.cctrSeq || 0) + 1;
    timers.current.cctrSeq = mine;
    if (!acct) return setCctrs([]);
    getReceiptCctrs(acct)
      .then((res) => {
        if (mine !== timers.current.cctrSeq || !res?.status) return;
        const found = res.data || [];
        setCctrs(found);
        setForm((p) => (p.cctr && !found.some((o) => o.value === p.cctr) ? { ...p, cctr: "" } : p));
      })
      .catch(() => {});
  };

  const setField = (name, value) => {
    const v = value ?? "";
    if (name === "amount" && !AMOUNT_RE.test(v)) return;
    if (name === "rnd" && !RND_RE.test(v)) return;
    const patch = { [name]: v };
    if (name === "cust") {
      timers.current.custValue = v;
      const mine = (timers.current.refSeq || 0) + 1;
      timers.current.refSeq = mine;
      if (!v) setRefs({ custBanks: [], cheques: [] });
      else
        getReceiptCustRefs(v)
          .then((res) => mine === timers.current.refSeq && res?.status && setRefs(res.data || {}))
          .catch(() => {});
    }
    if (name === "bank") {
      const b = data.banks.find((o) => o.value === v);
      if (b?.acct) {
        patch.acct = b.acct;
        patch.cctr = b.cctr || "";
        loadCctrs(b.acct);
      }
    }
    if (name === "acct") loadCctrs(v);
    setForm((p) => ({ ...p, ...patch }));
    setErrors((p) => ({ ...p, ...Object.fromEntries(Object.keys(patch).map((k) => [k, ""])) }));
  };

  const handleSave = () => {
    if (busy || !editable) return;
    const next = {};
    [
      ["date", "Please enter the date."],
      ["cust", "Please select the customer."],
      ["mode", "Please select the receipt mode."],
      ["bank", "Please select the bank / cash."],
      ["acct", "Please select the account."],
      ["cctr", "Please select the cost center."],
      ["anal", "Please select the A/c analysis."],
      ["divsn", "Please select the division."],
      ["remarks", "Please enter the remarks."],
    ].forEach(([k, m]) => {
      if (!form[k]) next[k] = m;
    });
    if (!num(form.amount)) next.amount = "Please enter the receipt amount.";
    if (lines.length && num(form.rnd) && !form.rndAcct) next.rndAcct = "Please select the rounding account.";
    setErrors(next);
    if (Object.keys(next).length) return;
    run("save", () => receiptAction("save", rcp?.id || "", form), "Unable to save the receipt.");
  };

  const send = async () => {
    if (busy || !rcp) return;
    if (!(await confirmAction("Send for authorization?", `Receipt ${rcp.id} can't be changed after this.`))) return;
    run("send", () => receiptAction("send", rcp.id), "Unable to send the receipt.");
  };

  const print = async () => {
    setBusy("print");
    try {
      await printReceipt(rcp.id);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to print." });
    } finally {
      setBusy("");
    }
  };

  // Bill Details: the bills / credits the receipt can settle, the saved ones ticked.
  const openBills = async () => {
    if (busy || !rcp) return;
    setBusy("bills");
    try {
      const b = ok(await getReceiptBills(rcp.id), "Unable to load the bills.");
      const ticks = Object.fromEntries([...b.dr, ...b.cr].filter((x) => x.ticked).map((x) => [x.key, x.amount]));
      setBills({ dr: b.dr, cr: b.cr, ticks, tab: b.dr.length || !b.cr.length ? "dr" : "cr", errors: {} });
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the bills." });
    } finally {
      setBusy("");
    }
  };
  const tick = (rows, on) =>
    setBills((p) => {
      const ticks = { ...p.ticks };
      rows.forEach((r) => (on ? (ticks[r.key] = ticks[r.key] ?? r.amount ?? r.max) : delete ticks[r.key]));
      return { ...p, ticks, errors: {} };
    });
  const setBillAmount = (key, v) => {
    if (!AMOUNT_RE.test(v)) return;
    setBills((p) => ({ ...p, ticks: { ...p.ticks, [key]: v }, errors: { ...p.errors, [`bill.${key}`]: "" } }));
  };
  const saveBills = async () => {
    if (busy) return;
    const mine = ++seq.current;
    setBusy("save");
    try {
      const res = await receiptAction("bills", rcp.id, { bills: bills.ticks });
      const next = ok(res, "Unable to save the bill details.");
      if (mine !== seq.current) return;
      show(next);
      setBills(null);
      notifySuccess(res.message || "Bill details saved.");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      setBills((p) => p && { ...p, errors: fieldErrors(error) });
      handleError(error, { context: TITLE, fallback: "Unable to save the bill details." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  if (!data) return <SDLPageLoader />;

  const ro = { disabled: true };
  const q = "col-lg-3 col-md-6";
  const sizes = data.sizes || {};
  const unadjusted = num(form.amount) + (lines.length ? num(form.rnd) : 0) + num(data.lines?.cr) - num(data.lines?.dr);
  const values = { ...form, unadjusted: money(rcp || form.amount ? unadjusted : "") };
  const fields = [
    ["date", "Date", "date", null, true, q],
    [
      "cust",
      "Customer",
      "select",
      custOpts,
      true,
      "col-lg-6 col-md-12",
      { onSearch: findCust, placeholder: "Type to search customers", disabled: lines.length > 0 },
    ],
    ["mode", "Receipt Mode", "select", data.modes, true, q],
    [
      "custBank",
      "Customer Bank",
      "select",
      withValue(refs.custBanks || [], form.custBank),
      false,
      q,
      { onAddNew: typed(sizes.custBank || 40), placeholder: "Select or type" },
    ],
    ["bank", "Bank / Cash", "select", data.banks, true, q],
    ["acct", "A/c Description", "select", data.accounts, true, q],
    ["cctr", "Cost Center", "select", cctrs, true, q],
    [
      "refNo",
      "Reference / Cheque No",
      "select",
      withValue(refs.cheques || [], form.refNo),
      false,
      q,
      { onAddNew: typed(sizes.refNo || 20), placeholder: "Select or type" },
    ],
    ["refDate", "Ref Date", "date", null, false, q],
    ["amount", "Receipt Amount", "number", null, true, q],
    ["unadjusted", "Unadjusted Amount", "formula", null, false, q, ro],
    ["anal", "A/c Analysis", "select", data.analysis, true, q],
    ["divsn", "Division", "select", data.divisions, true, q],
    ["remarks", "Remarks", "text", null, true, "col-lg-6 col-md-12"],
  ];
  const rndFields = [
    ["rndAcct", "Rounding A/c", "select", data.accounts, false, "col-lg-6 col-md-6"],
    ["rnd", "Rounding Amount", "formula", null, false, q],
  ];
  const recordColumns = [
    { field: "id", header: "Receipt No", style: { width: "13%" } },
    { field: "cust", header: "Customer" },
    { field: "date", header: "Date", style: { width: "11%" } },
    {
      field: "amount",
      header: "Amount",
      style: { width: "12%" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.amount),
    },
    { field: "statusText", header: "Status", style: { width: "16%" } },
  ];

  const pageTitle = taskMode ? task.name || TITLE : entry?.screen?.name || TITLE;
  const meta = rcp ? (
    <>
      <span>Receipt {rcp.id}</span>
      <Badge text={rcp.statusText} className={`ms-2 ${STATUS_BADGE[rcp.status] || "bg-secondary"}`} />
      {rcp.dishonour && <Badge text={`Dishonour ${rcp.dishonour.id}`} className="ms-2 bg-danger" />}
    </>
  ) : null;
  const note = taskMode
    ? "Receipts are authorized in the old EPP. Please authorize this one there."
    : rcp && rcp.status === "T"
      ? "Sent for authorization (done in the old EPP)."
      : null;

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle} meta={meta} note={note}>
        {!taskMode && (
          <div className="epp-mst-actions epp-ct-actions">
            <EppChangeLogButton screen="receipt" code={rcp?.id || ""} title={rcp?.id || ""} disabled={data.failed} />
            <div className="epp-ct-picker">
              <SDLReactSelect
                value={rcp?.id || ""}
                options={list.map((r) => ({ value: r.id, label: `${r.id} - ${r.cust}` }))}
                onChange={(id) => open(id || "")}
                placeholder={`Receipts (${list.length})`}
                isDisabled={Boolean(busy) || data.failed}
                maxShown={200}
              />
            </div>
            <EppViewToggle
              view={view}
              onToggle={() => {
                if (busy) return;
                if (rcp) open("");
                setView(view === "table" ? "form" : "table");
              }}
              disabled={Boolean(busy) || data.failed}
            />
          </div>
        )}
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {view === "table" ? (
            <EppRecordsTable
              rows={list.map((r) => ({ ...r, code: r.id }))}
              columns={recordColumns}
              openCode={rcp?.id ?? null}
              disabled={Boolean(busy)}
              changedWidth="150px"
              onOpen={(id) => open(id)}
              monthBy="date"
              noun="receipt(s)"
            />
          ) : data.failed ? (
            <div className="text-center text-muted py-5">Unable to load the receipts. Please try again.</div>
          ) : (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                handleSave();
              }}
            >
              <VendorGrid
                fields={fields}
                values={values}
                setField={setField}
                errors={errors}
                disabled={Boolean(busy) || !editable}
                sizes={{ remarks: sizes.remarks }}
                idPrefix="epp-rcp"
              />
              {lines.length > 0 && (
                <>
                  <h6 className="epp-rcp-head">Bill Details ({lines.length})</h6>
                  <RcpLinesTable lines={{ ...data.lines, rows: lines, advance: "" }} />
                  <div className="mt-2">
                    <VendorGrid
                      fields={rndFields}
                      values={values}
                      setField={setField}
                      errors={errors}
                      disabled={Boolean(busy) || !editable}
                      idPrefix="epp-rcp"
                    />
                  </div>
                </>
              )}
              {editable && !rcp && (
                <p className="text-muted small mt-3 mb-0 text-center">
                  Save the receipt first, then tick the bills it settles in Bill Details.
                </p>
              )}
              <div className="epp-vnd-form-actions">
                {editable && (
                  <SaveButton
                    type="submit"
                    onClick={undefined}
                    isSubmitting={busy === "save"}
                    disabled={Boolean(busy)}
                  />
                )}
                {editable && rcp && (
                  <button type="button" className="btn btn-primary" onClick={openBills} disabled={Boolean(busy)}>
                    <i className="ti ti-list-check me-1" />
                    {busy === "bills" ? "Loading..." : "Bill Details"}
                  </button>
                )}
                {data.canSend && !taskMode && (
                  <button type="button" className="btn btn-success" onClick={send} disabled={Boolean(busy)}>
                    <i className="ti ti-send me-1" />
                    {busy === "send" ? "Sending..." : "Send For Authorization"}
                  </button>
                )}
                {data.canPrint && !taskMode && (
                  <PrintButton onClick={print} busy={busy === "print"} disabled={Boolean(busy)} />
                )}
                {!taskMode && (rcp || editable) && <CancelButton onClick={() => open("")} disabled={Boolean(busy)} />}
              </div>
            </form>
          )}
        </div>
      </div>

      {bills && (
        <BillDetails
          bills={bills}
          amount={num(rcp?.amount)}
          busy={Boolean(busy)}
          saving={busy === "save"}
          onTab={(tab) => setBills((p) => ({ ...p, tab }))}
          onTick={tick}
          onAmount={setBillAmount}
          onSave={saveBills}
          onClose={() => !busy && setBills(null)}
        />
      )}
    </>
  );
};

/* Bill Details popup: bills (Dr) and credits (Cr) on two tabs, a tick and an amount each, the totals below. */
const BillDetails = ({ bills, amount, busy, saving, onTab, onTick, onAmount, onSave, onClose }) => {
  const { ticks, tab, errors } = bills;
  const dr = tickedTotal(bills.dr, ticks);
  const cr = tickedTotal(bills.cr, ticks);
  const left = amount + cr - dr;
  return (
    <EppModal
      title="Bill Details"
      subtitle="Tick the bills and credits this receipt settles"
      size="xl"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={onSave} isSubmitting={saving} disabled={busy || left < 0} />
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <EppTabs
        tabs={[
          { key: "dr", label: "Bills (Dr)", count: bills.dr.length },
          { key: "cr", label: "Credits (Cr)", count: bills.cr.length },
        ]}
        active={tab}
        onChange={onTab}
      >
        <RcpBillTable
          rows={bills[tab]}
          ticks={ticks}
          errors={errors}
          errPrefix="bill."
          columns={[
            { field: "seriesText", header: "Tran Ref", style: { width: "14%" } },
            { field: "refNo", header: "Bill No", style: { width: "13%" } },
            { field: "refDate", header: "Bill Date", style: { width: "11%" } },
            { field: "divsn", header: "Division", style: { width: "8%" } },
            { field: "site", header: "Site", style: { width: "8%" } },
          ]}
          amounts={[
            ["total", "Bill Amount"],
            ["max", "Open Amount"],
          ]}
          onTick={onTick}
          onAmount={onAmount}
          disabled={busy}
          emptyMessage={tab === "dr" ? "No open bills for this customer." : "No open credits for this customer."}
        />
      </EppTabs>
      <div className="epp-rcp-totals">
        <span>
          Amount Received <b>{money(amount)}</b>
        </span>
        <span>
          Total Dr <b>{money(dr)}</b>
        </span>
        <span>
          Total Cr <b>{money(cr)}</b>
        </span>
        <span className={left < 0 ? "text-danger" : undefined}>
          Remaining <b>{money(left)}</b>
        </span>
      </div>
      <RcpErrorList errors={errors} />
    </EppModal>
  );
};

export default EppReceipt;
