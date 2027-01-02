import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import PrintButton from "../../../../../shared/components/buttons/PrintButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import {
  crNoteAction,
  getCrNote,
  getCrNoteAcct,
  getCrNoteCctrs,
  getCrNoteCustomer,
  getCrNoteTask,
  openCrNoteDoc,
  printCrNote,
  saveCrNote,
  searchCrNoteCustomers,
} from "../../../services/eppCrNoteService";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import RcpBillTable, { RcpErrorList } from "./RcpBillTable";
import { AMOUNT_RE, money, num, tickedTotal } from "./receiptUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./receipt.css";

// What the two notes show differently.
const KINDS = {
  C: { title: "Misc Credit Note", name: "Credit Note", plural: "Credit Notes", screen: "misc_cr_customer" },
  D: { title: "Misc Debit Note", name: "Debit Note", plural: "Debit Notes", screen: "misc_dr_customer" },
};
const FAILED = {
  failed: true,
  list: [],
  note: null,
  lines: { rows: [], total: "0.00" },
  bills: [],
  divisions: [],
  accounts: [],
};
const EMPTY = { date: "", cust: "", divsn: "", acct: "", cctr: "", remarks: "" };
const NO_LINE = { acct: "", cctr: "", anal: "", amount: "" };
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const STATUS_BADGE = { N: "bg-secondary", T: "bg-info", C: "bg-success" };
const formOf = (r) => (r ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k] ?? ""])) : EMPTY);
const ticksOf = (bills) => Object.fromEntries((bills || []).filter((b) => b.ticked).map((b) => [b.key, b.amount]));

/*
 * EPP > Accounts > Receipt > Misc Credit Note (old misc_cr_customer.php, kind "C") and Misc Debit Note
 * (misc_dr_customer.php, kind "D", via EppMiscDrNote.jsx; series MD, no Invoice section, as the old page).
 * A credit note to a customer (series MC),
 * whose amount is the total of its details (Add Details: an account, its cost center, analysis, amount), with an
 * optional document. Under Invoice, tick the customer's open bills it adjusts. Save, add the details, then Send For
 * Authorization. Authorizing (and posting) stays in the old EPP; its "misc_cr_note_rcp" / "misc_dr_note_rcp" task
 * opens this page read-only. Print once authorized.
 */
const EppMiscCrNote = ({ entry, task, kind = "C" }) => {
  const K = KINDS[kind];
  const TITLE = K.title;
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getCrNote response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [custOpts, setCustOpts] = useState([]);
  const [cctrs, setCctrs] = useState([]);
  const [file, setFile] = useState(null);
  const [adj, setAdj] = useState({ ticks: {}, errors: {} });
  const [line, setLine] = useState(null); // Add Details popup: { values, errors, cctrs, analyses } | null
  const [busy, setBusy] = useState(""); // "" | load | save | line | delete | bills | send | print
  const seq = useRef(0);
  const reqs = useRef({});
  const fileRef = useRef(null);

  const show = (next) => {
    setData(next);
    setForm(formOf(next.note));
    setErrors({});
    setCctrs(next.cctrs || []);
    setCustOpts(next.note?.cust ? [{ value: next.note.cust, label: next.note.custText || next.note.cust }] : []);
    reqs.current.custValue = next.note?.cust || "";
    setAdj({ ticks: ticksOf(next.bills), errors: {} });
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
    if (!taskMode) findCust("");
  };

  // The latest answer of each lookup wins.
  const latest = (name, call, use) => {
    const mine = (reqs.current[name] || 0) + 1;
    reqs.current[name] = mine;
    call()
      .then((res) => mine === reqs.current[name] && res?.status && use(res.data))
      .catch(() => {});
  };

  // The customer picker's matches for what is typed (the chosen one kept).
  function findCust(q) {
    clearTimeout(reqs.current.custTimer);
    reqs.current.custTimer = setTimeout(
      () =>
        latest(
          "custQ",
          () => searchCrNoteCustomers(kind, q),
          (found) =>
            setCustOpts((p) => {
              const list = found || [];
              const chosen = p.filter(
                (o) => o.value === reqs.current.custValue && !list.some((f) => f.value === o.value),
              );
              return [...chosen, ...list];
            }),
        ),
      q ? 300 : 0,
    );
  }

  useEffect(() => {
    const mine = ++seq.current;
    (taskMode ? getCrNoteTask(kind, task.id) : getCrNote(kind))
      .then((res) => mine === seq.current && show(ok(res, `Unable to load the ${K.plural.toLowerCase()}.`)))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: `Unable to load the ${K.plural.toLowerCase()}.` });
        setData(FAILED);
      });
  }, [taskMode, task?.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (what, call, fallback, { quiet = false, onError, onDone } = {}) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return false;
      show(next);
      onDone?.();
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
  const crn = data?.note || null;
  const lines = data?.lines?.rows || [];
  const bills = data?.bills || [];
  const editable = !taskMode && Boolean(data?.canEdit) && !data?.failed;

  const open = (id) => {
    if (busy) return;
    run("load", () => getCrNote(kind, id), `Unable to load the ${K.name.toLowerCase()}.`, { quiet: true }).then(
      (done) => done && id && setView("form"),
    );
  };

  const pickCctrs = (acct) => {
    setCctrs([]);
    if (!acct) return;
    latest(
      "cctrs",
      () => getCrNoteCctrs(kind, acct),
      (opts) => {
        setCctrs(opts || []);
        setForm((p) => ({ ...p, cctr: opts?.length === 1 ? opts[0].value : p.cctr }));
      },
    );
  };

  const setField = (name, value) => {
    const v = value ?? "";
    const patch = { [name]: v };
    if (name === "cust") {
      reqs.current.custValue = v;
      if (v)
        // As the old page: the customer's AR account and cost center.
        latest(
          "cust",
          () => getCrNoteCustomer(kind, v),
          (d) => {
            if (!d?.acct) return;
            setForm((p) => ({ ...p, acct: d.acct, cctr: d.cctr || "" }));
            setCctrs(d.cctrs || []);
          },
        );
    }
    if (name === "acct") {
      patch.cctr = "";
      pickCctrs(v);
    }
    setForm((p) => ({ ...p, ...patch }));
    setErrors((p) => ({ ...p, ...Object.fromEntries(Object.keys(patch).map((k) => [k, ""])) }));
  };

  const handleSave = () => {
    if (busy || !editable) return;
    const next = {};
    [
      ["date", "Please enter the date."],
      ["cust", "Please select the customer."],
      ["acct", "Please select the account."],
      ["cctr", "Please select the cost center."],
    ].forEach(([k, m]) => {
      if (!form[k]) next[k] = m;
    });
    setErrors(next);
    if (Object.keys(next).length) return;
    run("save", () => saveCrNote(kind, crn?.id || "", form, file), `Unable to save the ${K.name.toLowerCase()}.`);
  };

  // Add Details popup.
  const setLineField = (name, value) => {
    const v = value ?? "";
    if (name === "amount" && !AMOUNT_RE.test(v)) return;
    setLine((p) => ({
      ...p,
      values: { ...p.values, [name]: v, ...(name === "acct" ? { cctr: "", anal: "" } : {}) },
      ...(name === "acct" ? { cctrs: [], analyses: [] } : {}),
      errors: {},
    }));
    if (name === "acct" && v)
      latest(
        "acct",
        () => getCrNoteAcct(kind, v),
        (d) =>
          setLine(
            (p) =>
              p && {
                ...p,
                cctrs: d?.cctrs || [],
                analyses: d?.analyses || [],
                values: { ...p.values, cctr: d?.cctrs?.length === 1 ? d.cctrs[0].value : p.values.cctr },
              },
          ),
      );
  };
  const saveLine = () => {
    if (busy) return;
    const v = line.values;
    const next = {};
    if (!v.acct) next.acct = "Please select the account.";
    if (!v.cctr) next.cctr = "Please select the cost center.";
    if (!num(v.amount)) next.amount = "Please enter the amount.";
    if (Object.keys(next).length) return setLine((p) => ({ ...p, errors: next }));
    run("line", () => crNoteAction(kind, "line", crn.id, v), "Unable to add the detail.", {
      onError: (fe) => setLine((p) => p && { ...p, errors: fe }),
      onDone: () => setLine(null),
    });
  };
  const deleteLine = async (row) => {
    if (busy) return;
    if (!(await confirmAction("Delete this detail?", `${row.acct}: ${money(row.amount)}`))) return;
    run("delete", () => crNoteAction(kind, "deleteLine", crn.id, { lineId: row.id }), "Unable to delete the detail.");
  };

  // Invoice: the ticked bills and their amounts.
  const tick = (rows, on) =>
    setAdj((p) => {
      const ticks = { ...p.ticks };
      rows.forEach((r) => (on ? (ticks[r.key] = ticks[r.key] ?? r.max) : delete ticks[r.key]));
      return { ticks, errors: {} };
    });
  const setBillAmount = (key, v) =>
    AMOUNT_RE.test(v) && setAdj((p) => ({ ticks: { ...p.ticks, [key]: v }, errors: {} }));
  const saveBills = () => {
    if (busy) return;
    run(
      "bills",
      () => crNoteAction(kind, "bills", crn.id, { bills: adj.ticks }),
      "Unable to save the invoice adjustments.",
      {
        onError: (fe) => setAdj((p) => ({ ...p, errors: fe })),
      },
    );
  };

  const send = async () => {
    if (busy || !crn) return;
    if (!(await confirmAction("Send for authorization?", `${K.name} ${crn.id} can't be changed after this.`))) return;
    run("send", () => crNoteAction(kind, "send", crn.id), `Unable to send the ${K.name.toLowerCase()}.`);
  };

  const print = async () => {
    setBusy("print");
    try {
      await printCrNote(kind, crn.id);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to print." });
    } finally {
      setBusy("");
    }
  };
  const openDoc = async () => {
    try {
      await openCrNoteDoc(kind, crn.id);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to open the document." });
    }
  };

  if (!data) return <SDLPageLoader />;

  const ro = { disabled: true };
  const q = "col-lg-3 col-md-6";
  const sizes = data.sizes || {};
  const keep = (opts, value, text) =>
    value && !opts.some((o) => o.value === value) ? [{ value, label: text || value }, ...opts] : opts;
  const values = { ...form, amount: money(data.lines?.total ?? 0) };
  const fields = [
    ["date", "Date", "date", null, true, q],
    [
      "cust",
      "Customer",
      "select",
      custOpts,
      true,
      "col-lg-6 col-md-12",
      { onSearch: findCust, placeholder: "Type to search customers", disabled: bills.some((b) => b.ticked) },
    ],
    ["divsn", "Division", "select", keep(data.divisions, form.divsn), false, q],
    ["acct", "A/c", "select", keep(data.accounts, form.acct), true, "col-lg-6 col-md-12"],
    ["cctr", "Cost Center", "select", keep(cctrs, form.cctr), true, q],
    ["amount", "Amount", "formula", null, false, q, ro],
    ["remarks", "Remark", "text", null, false, "col-lg-6 col-md-12"],
  ];
  const lineColumns = [
    { field: "acct", header: "A/c Description" },
    { field: "cctr", header: "Cost Center", style: { width: "24%" } },
    { field: "anal", header: "A/c Analysis", style: { width: "20%" } },
    {
      field: "amount",
      header: "Amount",
      style: { width: "13%" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.amount),
    },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "70px" },
            className: "text-center",
            body: (r) => (
              <DeleteButton
                onClick={() => deleteLine(r)}
                disabled={r.busy || r.adjusted}
                ariaLabel={r.adjusted ? "Untick the invoices first" : "Delete"}
              />
            ),
          },
        ]
      : []),
  ];
  const recordColumns = [
    { field: "id", header: "Note No", style: { width: "13%" } },
    { field: "cust", header: "Customer" },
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
  const noteAmount = num(data.lines?.total);
  const adjusted = tickedTotal(bills, adj.ticks);
  const left = noteAmount - adjusted;
  const savedAdj = bills.some((b) => b.ticked); // as the old page: no detail deleted while invoices are adjusted
  const showBills = kind === "C" && crn && (editable || savedAdj); // the old debit page has no Invoice section

  const pageTitle = taskMode ? task.name || TITLE : entry?.screen?.name || TITLE;
  const meta = crn ? (
    <>
      <span>
        {K.name} {crn.id}
      </span>
      <Badge text={crn.statusText} className={`ms-2 ${STATUS_BADGE[crn.status] || "bg-secondary"}`} />
    </>
  ) : null;
  const note = taskMode
    ? `${K.plural} are authorized in the old EPP. Please authorize this one there.`
    : crn && crn.status === "T"
      ? "Sent for authorization (done in the old EPP)."
      : null;

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle} meta={meta} note={note}>
        {!taskMode && (
          <div className="epp-mst-actions epp-ct-actions">
            <EppChangeLogButton screen={K.screen} code={crn?.id || ""} title={crn?.id || ""} disabled={data.failed} />
            <div className="epp-ct-picker">
              <SDLReactSelect
                value={crn?.id || ""}
                options={list.map((r) => ({ value: r.id, label: `${r.id} - ${r.cust}` }))}
                onChange={(id) => open(id || "")}
                placeholder={`${K.plural} (${list.length})`}
                isDisabled={Boolean(busy) || data.failed}
                maxShown={200}
              />
            </div>
            <EppViewToggle
              view={view}
              onToggle={() => {
                if (busy) return;
                if (crn) open("");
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
              openCode={crn?.id ?? null}
              disabled={Boolean(busy)}
              changedWidth="150px"
              onOpen={(id) => open(id)}
              monthBy="date"
              noun="note(s)"
            />
          ) : data.failed ? (
            <div className="text-center text-muted py-5">
              Unable to load the {K.plural.toLowerCase()}. Please try again.
            </div>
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
                  sizes={{ remarks: sizes.remarks }}
                  idPrefix="epp-crn"
                />
                <div className="row g-3 mt-0">
                  <div className="col-lg-6">
                    <label className="form-label d-block" htmlFor={editable ? "epp-crn-document" : undefined}>
                      Document
                    </label>
                    {editable && (
                      <input
                        id="epp-crn-document"
                        ref={fileRef}
                        type="file"
                        accept={DOC_ACCEPT}
                        className={`form-control${errors.document ? " is-invalid" : ""}`}
                        onChange={(event) => {
                          setFile(event.target.files?.[0] || null);
                          setErrors((p) => ({ ...p, document: "" }));
                        }}
                        disabled={Boolean(busy)}
                      />
                    )}
                    {errors.document && <div className="invalid-feedback d-block">{errors.document}</div>}
                    {crn?.hasDoc && (
                      <button type="button" className="btn btn-link btn-sm p-0 mt-1" onClick={openDoc}>
                        <i className="ti ti-file-download me-1" />
                        View {crn.docName || "the document"}
                      </button>
                    )}
                    {crn?.docSaved && !crn.hasDoc && (
                      <div className="form-text">
                        {crn.docName ? `${crn.docName}: attached` : "Attached"} in the old EPP; it opens there.
                      </div>
                    )}
                    {editable && (
                      <div className="form-text">
                        PDF, Word, Excel, JPG or PNG, up to 2 MB{crn?.docSaved ? ". A new one replaces it." : "."}
                      </div>
                    )}
                    {!editable && !crn?.docSaved && <div className="form-text">No document.</div>}
                  </div>
                </div>
                {editable && !crn && (
                  <p className="text-muted small mt-3 mb-0 text-center">
                    Save the {K.name.toLowerCase()} first, then add its details. The amount is their total.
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
                  {!taskMode && (crn || editable) && <CancelButton onClick={() => open("")} disabled={Boolean(busy)} />}
                </div>
              </form>
              {crn && (
                <>
                  <div className="epp-rcp-bar">
                    <h6 className="epp-rcp-head">Details ({lines.length})</h6>
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setLine({ values: NO_LINE, errors: {}, cctrs: [], analyses: [] })}
                        disabled={Boolean(busy)}
                      >
                        <i className="ti ti-plus me-1" />
                        Add Details
                      </button>
                    )}
                  </div>
                  <SDLDataTable
                    data={lines.map((r) => ({ ...r, busy: Boolean(busy), adjusted: savedAdj }))}
                    columns={lineColumns}
                    dataKey="id"
                    tableStyle={{ width: "100%", tableLayout: "fixed" }}
                    emptyMessage={`No details yet. Add the accounts this ${K.name.toLowerCase()} is for.`}
                  />
                  {lines.length > 0 && (
                    <div className="epp-rcp-totals">
                      <span>
                        Total <b>{money(data.lines.total)}</b>
                      </span>
                    </div>
                  )}
                </>
              )}
              {showBills && (
                <div className="epp-rcp-adj">
                  <h6 className="epp-rcp-head">Invoice ({bills.length})</h6>
                  <RcpBillTable
                    rows={bills}
                    ticks={adj.ticks}
                    errors={adj.errors}
                    errPrefix="bill."
                    columns={[
                      { field: "seriesText", header: "Tran Ref", style: { width: "15%" } },
                      { field: "refNo", header: "Bill No", style: { width: "14%" } },
                      { field: "refDate", header: "Bill Date", style: { width: "11%" } },
                      { field: "divsn", header: "Division", style: { width: "9%" } },
                    ]}
                    amounts={[
                      ["total", "Bill Amount"],
                      ["adjusted", "Adjusted"],
                      ["max", "Open Amount"],
                    ]}
                    onTick={tick}
                    onAmount={setBillAmount}
                    disabled={Boolean(busy) || !editable}
                    emptyMessage="No open bills for this customer."
                  />
                  <div className="epp-rcp-totals">
                    <span>
                      Note Amount <b>{money(noteAmount)}</b>
                    </span>
                    <span>
                      Adjusted <b>{money(adjusted)}</b>
                    </span>
                    <span className={left < 0 ? "text-danger" : undefined}>
                      Remaining <b>{money(left)}</b>
                    </span>
                  </div>
                  <RcpErrorList errors={adj.errors} />
                  {editable && bills.length > 0 && (
                    <div className="epp-vnd-form-actions">
                      <SaveButton
                        onClick={saveBills}
                        isSubmitting={busy === "bills"}
                        disabled={Boolean(busy) || left < 0}
                      >
                        Save Adjustments
                      </SaveButton>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {line && (
        <EppModal
          title="Add Details"
          subtitle={`${K.name} ${crn.id}`}
          size="lg"
          busy={busy === "line"}
          onClose={() => busy !== "line" && setLine(null)}
          onSubmit={saveLine}
          footer={
            <>
              <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "line"} disabled={Boolean(busy)} />
              <CancelButton onClick={() => setLine(null)} disabled={busy === "line"} />
            </>
          }
        >
          <VendorGrid
            fields={[
              ["acct", "A/c Code", "select", data.lineAccounts || [], true, "col-md-6"],
              ["cctr", "Cost Center", "select", line.cctrs, true, "col-md-6"],
              ["anal", "A/c Analysis", "select", line.analyses, false, "col-md-6"],
              ["amount", "Amount", "formula", null, true, "col-md-6"],
            ]}
            values={line.values}
            setField={setLineField}
            errors={line.errors}
            disabled={busy === "line"}
            idPrefix="epp-crn-line"
          />
        </EppModal>
      )}
    </>
  );
};

export default EppMiscCrNote;
