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
  getMiscReceipt,
  getMiscReceiptCctrs,
  getMiscReceiptParty,
  getMiscReceiptTask,
  getMiscReceiptType,
  miscReceiptAction,
  printMiscReceipt,
} from "../../../services/eppMiscReceiptService";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import RcpBillTable, { RcpErrorList } from "./RcpBillTable";
import { AMOUNT_RE, money, num, tickedTotal } from "./receiptUtils";
import "./receipt.css";

const TITLE = "Miscellaneous Receipt";
const FAILED = { failed: true, list: [], receipt: null, advances: [], types: [], modes: [], banks: [], analysis: [] };
const EMPTY = {
  date: "",
  type: "",
  code: "",
  mode: "",
  bank: "",
  acct: "",
  cctr: "",
  partyBank: "",
  refNo: "",
  anal: "",
  amount: "",
  remarks: "",
};
const RND_RE = /^-?\d{0,6}(\.\d{0,2})?$/;
const STATUS_BADGE = { N: "bg-secondary", T: "bg-info", C: "bg-success" };
const formOf = (r) => (r ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k] ?? ""])) : EMPTY);
// The adjustments as saved: the ticked advances' amounts, the rounding and its account (default: sys param acct_rnd).
const adjOf = (d) => ({
  ticks: Object.fromEntries((d.advances || []).filter((a) => a.ticked).map((a) => [a.key, a.amount])),
  rnd: d.receipt && Number(d.receipt.rnd) ? d.receipt.rnd : "",
  rndAcct: d.receipt?.rndAcct || d.rndAcct || "",
  errors: {},
});

/*
 * EPP > Accounts > Receipt > Misc Receipt (old misc_receipt.php): a receipt from any party (sundry type + name), series
 * RV. Save it, tick the party's advances / debit notes it adjusts (with any rounding), then Send For Authorization.
 * Authorizing (and posting) stays in the old EPP; its "misc_receipt" task opens this page read-only. Print once
 * authorized.
 */
const EppMiscReceipt = ({ entry, task }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getMiscReceipt response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [opts, setOpts] = useState({ parties: [], accounts: [], cctrs: [] });
  const [adj, setAdj] = useState(adjOf({}));
  const [busy, setBusy] = useState(""); // "" | load | save | adjust | send | print
  const seq = useRef(0);
  const reqs = useRef({});

  const show = (next) => {
    setData(next);
    setForm(formOf(next.receipt));
    setErrors({});
    setOpts({ parties: next.parties || [], accounts: next.accounts || [], cctrs: next.cctrs || [] });
    setAdj(adjOf(next));
  };

  useEffect(() => {
    const mine = ++seq.current;
    (taskMode ? getMiscReceiptTask(task.id) : getMiscReceipt())
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the misc receipts.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the misc receipts." });
        setData(FAILED);
      });
  }, [taskMode, task?.id]);

  const run = async (what, call, fallback, { quiet = false, onError } = {}) => {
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
      if (onError) onError(fe);
      else if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const rcp = data?.receipt || null;
  const editable = !taskMode && Boolean(data?.canEdit) && !data?.failed;

  const open = (id) => {
    if (busy) return;
    run("load", () => getMiscReceipt(id), "Unable to load the misc receipt.", { quiet: true }).then(
      (done) => done && id && setView("form"),
    );
  };

  // The latest answer of each lookup wins (type, party, account).
  const latest = (name, call, use) => {
    const mine = (reqs.current[name] || 0) + 1;
    reqs.current[name] = mine;
    call()
      .then((res) => mine === reqs.current[name] && res?.status && use(res.data))
      .catch(() => {});
  };
  const loadCctrs = (acct) =>
    acct
      ? latest(
          "cctrs",
          () => getMiscReceiptCctrs(acct),
          (cctrs) => {
            setOpts((p) => ({ ...p, cctrs: cctrs || [] }));
            setForm((p) => (p.cctr && !(cctrs || []).some((o) => o.value === p.cctr) ? { ...p, cctr: "" } : p));
          },
        )
      : setOpts((p) => ({ ...p, cctrs: [] }));

  const setField = (name, value) => {
    const v = value ?? "";
    if (name === "amount" && !AMOUNT_RE.test(v)) return;
    const patch = { [name]: v };
    if (name === "type") {
      Object.assign(patch, { code: "", acct: "", cctr: "" });
      setOpts({ parties: [], accounts: [], cctrs: [] });
      if (v)
        latest(
          "type",
          () => getMiscReceiptType(v),
          (d) => setOpts((p) => ({ ...p, parties: d.parties || [], accounts: d.accounts || [] })),
        );
    }
    if (name === "code" && v && form.type) {
      latest(
        "party",
        () => getMiscReceiptParty(form.type, v),
        (d) => {
          setOpts((p) => ({ ...p, cctrs: d.cctrs || [] }));
          setForm((p) => ({ ...p, acct: d.acct || p.acct, cctr: d.cctr || (d.acct ? "" : p.cctr) }));
        },
      );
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
      ["type", "Please select the sundry type."],
      ["code", "Please select the sundry name."],
      ["mode", "Please select the receipt mode."],
      ["bank", "Please select the bank."],
      ["acct", "Please select the account."],
      ["cctr", "Please select the cost center."],
      ["anal", "Please select the A/c analysis."],
    ].forEach(([k, m]) => {
      if (!form[k]) next[k] = m;
    });
    if (!num(form.amount)) next.amount = "Please enter the amount.";
    setErrors(next);
    if (Object.keys(next).length) return;
    run("save", () => miscReceiptAction("save", rcp?.id || "", form), "Unable to save the misc receipt.");
  };

  const saveAdjust = () => {
    if (busy || !rcp) return;
    run(
      "adjust",
      () => miscReceiptAction("adjust", rcp.id, { advances: adj.ticks, rnd: adj.rnd, rndAcct: adj.rndAcct }),
      "Unable to save the adjustments.",
      { onError: (fe) => setAdj((p) => ({ ...p, errors: fe })) },
    );
  };

  const send = async () => {
    if (busy || !rcp) return;
    if (!(await confirmAction("Send for authorization?", `Receipt ${rcp.id} can't be changed after this.`))) return;
    run("send", () => miscReceiptAction("send", rcp.id), "Unable to send the misc receipt.");
  };

  const print = async () => {
    setBusy("print");
    try {
      await printMiscReceipt(rcp.id);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to print." });
    } finally {
      setBusy("");
    }
  };

  if (!data) return <SDLPageLoader />;

  const ro = { disabled: true };
  const q = "col-lg-3 col-md-6";
  const sizes = data.sizes || {};
  const bank = data.banks.find((b) => b.value === form.bank);
  const sameBank = rcp && form.bank === rcp.bank;
  const values = {
    ...form,
    acctBal: bank?.acctText || (sameBank ? rcp.acctBal : ""),
    cctrBal: bank?.cctrText || (sameBank ? rcp.cctrBal : ""),
  };
  const fields = [
    ["date", "Date", "date", null, true, q],
    ["type", "Sundry Type", "select", data.types, true, q],
    [
      "code",
      "Sundry Name",
      "select",
      opts.parties,
      true,
      "col-lg-6 col-md-12",
      { placeholder: form.type ? `Please Select (${opts.parties.length})` : "Select the sundry type first" },
    ],
    ["mode", "Receipt Mode", "select", data.modes, true, q],
    ["bank", "Bank", "select", data.banks, true, q],
    ["acctBal", "A/c Balance", "formula", null, false, q, ro],
    ["cctrBal", "Cost Center Balance", "formula", null, false, q, ro],
    ["acct", "A/c", "select", opts.accounts, true, q],
    ["cctr", "Cost Center", "select", opts.cctrs, true, q],
    ["partyBank", "Sundry Bank", "text", null, false, q],
    ["refNo", "Reference No", "text", null, false, q],
    ["anal", "A/c Analysis", "select", data.analysis, true, q],
    ["amount", "Amount", "number", null, true, q],
    ["remarks", "Remarks", "text", null, false, "col-lg-6 col-md-12"],
  ];
  const recordColumns = [
    { field: "id", header: "Receipt No", style: { width: "13%" } },
    { field: "party", header: "Sundry Name" },
    { field: "type", header: "Sundry Type", style: { width: "12%" } },
    { field: "date", header: "Date", style: { width: "11%" } },
    {
      field: "amount",
      header: "Amount",
      style: { width: "11%" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.amount),
    },
    { field: "statusText", header: "Status", style: { width: "14%" } },
  ];

  const pageTitle = taskMode ? task.name || TITLE : entry?.screen?.name || TITLE;
  const meta = rcp ? (
    <>
      <span>Receipt {rcp.id}</span>
      <Badge text={rcp.statusText} className={`ms-2 ${STATUS_BADGE[rcp.status] || "bg-secondary"}`} />
    </>
  ) : null;
  const note = taskMode
    ? "Misc receipts are authorized in the old EPP. Please authorize this one there."
    : rcp && rcp.status === "T"
      ? "Sent for authorization (done in the old EPP)."
      : null;

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle} meta={meta} note={note}>
        {!taskMode && (
          <div className="epp-mst-actions epp-ct-actions">
            <EppChangeLogButton
              screen="misc_receipt"
              code={rcp?.id || ""}
              title={rcp?.id || ""}
              disabled={data.failed}
            />
            <div className="epp-ct-picker">
              <SDLReactSelect
                value={rcp?.id || ""}
                options={list.map((r) => ({ value: r.id, label: `${r.id} - ${r.party}` }))}
                onChange={(id) => open(id || "")}
                placeholder={`Misc Receipts (${list.length})`}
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
            <div className="text-center text-muted py-5">Unable to load the misc receipts. Please try again.</div>
          ) : (
            <>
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
                  sizes={{ remarks: sizes.remarks, refNo: sizes.refNo, partyBank: sizes.partyBank }}
                  idPrefix="epp-mrc"
                />
                {editable && !rcp && (
                  <p className="text-muted small mt-3 mb-0 text-center">
                    Save the receipt first, then tick the advances / debit notes it adjusts.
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
              {rcp && (
                <Adjustments
                  advances={data.advances}
                  amount={num(rcp.amount)}
                  adj={adj}
                  setAdj={setAdj}
                  rndAccounts={data.rndAccounts || []}
                  editable={editable}
                  busy={Boolean(busy)}
                  saving={busy === "adjust"}
                  onSave={saveAdjust}
                />
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

/* Advance / Debit Note: the party's open advances and debit notes, a tick and an amount each, the rounding. */
const Adjustments = ({ advances, amount, adj, setAdj, rndAccounts, editable, busy, saving, onSave }) => {
  const { ticks, errors } = adj;
  const total = tickedTotal(advances, ticks);
  const left = amount - total + num(adj.rnd);
  const off = busy || !editable;
  const tick = (rows, on) =>
    setAdj((p) => {
      const next = { ...p.ticks };
      rows.forEach((r) => (on ? (next[r.key] = next[r.key] ?? r.max) : delete next[r.key]));
      return { ...p, ticks: next, rnd: "", errors: {} }; // as the old page: changing the ticks clears the rounding
    });
  const set = (patch) => setAdj((p) => ({ ...p, ...patch, errors: {} }));
  return (
    <div className="epp-rcp-adj">
      <h6 className="epp-rcp-head">Advance / Debit Note ({advances.length})</h6>
      <RcpBillTable
        rows={advances}
        ticks={ticks}
        errors={errors}
        errPrefix="adv."
        columns={[
          { field: "refNo", header: "Bill No", style: { width: "16%" } },
          { field: "date", header: "Bill Date", style: { width: "13%" } },
          { field: "series", header: "Type", style: { width: "11%" } },
        ]}
        amounts={[
          ["total", "Total Amount"],
          ["adjusted", "Adjusted"],
          ["max", "Open Amount"],
        ]}
        onTick={tick}
        onAmount={(key, v) =>
          AMOUNT_RE.test(v) && setAdj((p) => ({ ...p, ticks: { ...p.ticks, [key]: v }, rnd: "", errors: {} }))
        }
        disabled={off}
        amountWidth="16%"
        emptyMessage="No open advances or debit notes for this party."
      />
      <div className="epp-rcp-totals">
        <span>
          Amount <b>{money(amount)}</b>
        </span>
        <span>
          Adjusted <b>{money(total)}</b>
        </span>
        <span className={left < 0 ? "text-danger" : undefined}>
          Unadjusted <b>{money(left)}</b>
        </span>
      </div>
      <RcpErrorList errors={errors} skip={["rnd", "rndAcct"]} />
      <div className="mt-2">
        <VendorGrid
          fields={[
            ["rnd", "Rounding Amount", "formula", null, false, "col-lg-3 col-md-6"],
            ["rndAcct", "Rounding A/c", "select", rndAccounts, false, "col-lg-6 col-md-6"],
          ]}
          values={adj}
          setField={(name, v) => (name !== "rnd" || RND_RE.test(v ?? "")) && set({ [name]: v ?? "" })}
          errors={errors}
          disabled={off}
          idPrefix="epp-mrc-adj"
        />
      </div>
      {editable && (
        <div className="epp-vnd-form-actions">
          <SaveButton onClick={onSave} isSubmitting={saving} disabled={busy || left < 0}>
            Save Adjustments
          </SaveButton>
        </div>
      )}
    </div>
  );
};

export default EppMiscReceipt;
