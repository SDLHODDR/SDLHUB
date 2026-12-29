import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import PrintButton from "../../../../../shared/components/buttons/PrintButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getDrcrNoteTask, getDrcrNotes, printDrcrNote, saveDrcrNoteDate } from "../../../services/eppDrcrNoteService";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppModal from "../../../components/common/EppModal";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "./receiptUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./receipt.css";

const TITLE = "Dr/Cr Note List";
const FAILED = { failed: true, customers: [], notes: [], note: null, cust: "" };
const STATUS_BADGE = { true: "bg-success", false: "bg-warning" };
const right = { className: "text-end", alignHeader: "right" };

/*
 * EPP > Accounts > Receipt > Dr/Cr Note List (old drcr_notercp.php): pick a customer to list its sale return credit
 * notes (of the EPP year, and any not yet authorized); View shows a note's items, taxes and totals, its transaction
 * date (changeable until it is authorized) and, once authorized, Print. A "so_cr_note" task opens its note here:
 * Authorize (with the customer's debit note no. and date) passes it to the next approver, or, for the last one, posts it.
 */
const EppDrcrNoteList = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getDrcrNotes response | FAILED
  const [view, setView] = useState(null); // the note open in the View popup (menu) | null
  const [date, setDate] = useState({ value: "", error: "" });
  const [dr, setDr] = useState({ drNote: "", drDate: "", errors: {} }); // task: the customer's debit note
  const [busy, setBusy] = useState(""); // "" | load | date | print
  const seq = useRef(0);

  const show = (next, open = false) => {
    setData(next);
    setDate({ value: next.note?.dateIso || "", error: "" });
    setDr({ drNote: next.note?.drNote || "", drDate: next.note?.drDateIso || "", errors: {} });
    setView(open && next.note ? next.note : null);
  };

  const load = async (call, fallback, open = false) => {
    const mine = ++seq.current;
    setBusy("load");
    try {
      const next = ok(await call(), fallback);
      if (mine === seq.current) show(next, open);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback });
      setData((p) => p || FAILED);
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  useEffect(() => {
    load(() => (taskMode ? getDrcrNoteTask(task.id) : getDrcrNotes()), "Unable to load the credit notes.");
  }, [taskMode, task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickCust = (cust) => !busy && load(() => getDrcrNotes(cust || ""), "Unable to load the credit notes.");
  const openNote = (id) => !busy && load(() => getDrcrNotes(data.cust, id), "Unable to load the credit note.", true);

  const saveDate = async () => {
    const note = taskMode ? data.note : view;
    if (busy || !note) return;
    if (!date.value) return setDate((p) => ({ ...p, error: "Please enter the date." }));
    setBusy("date");
    try {
      const res = await saveDrcrNoteDate(note.id, date.value, taskMode ? task.id : "");
      const next = ok(res, "Unable to save the date.");
      notifySuccess(res.message || "Saved.");
      show(next, !taskMode);
    } catch (error) {
      setDate((p) => ({ ...p, error: fieldErrors(error).date || "" }));
      handleError(error, { context: TITLE, fallback: "Unable to save the date." });
    } finally {
      setBusy("");
    }
  };

  const print = async (id) => {
    setBusy("print");
    try {
      await printDrcrNote(id);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to print." });
    } finally {
      setBusy("");
    }
  };

  // Authorize (task): the customer's debit note no. and date go with it.
  const getExtra = () => {
    if (dr.drNote.length > (data?.sizes?.drNote || 20)) {
      setDr((p) => ({ ...p, errors: { drNote: `At most ${data.sizes.drNote} characters.` } }));
      return null;
    }
    return { drNote: dr.drNote.trim(), drDate: dr.drDate };
  };

  if (!data) return <SDLPageLoader />;

  const columns = [
    { field: "id", header: "Credit Note", style: { width: "14%" } },
    { field: "date", header: "Date", style: { width: "11%" } },
    { field: "returnNo", header: "Return No", style: { width: "14%" } },
    { field: "invoiceNo", header: "Invoice No", style: { width: "14%" } },
    { field: "invoiceDate", header: "Invoice Date", style: { width: "12%" } },
    { field: "amount", header: "Amount", style: { width: "12%" }, ...right, body: (r) => money(r.amount) },
    { field: "statusText", header: "Status" },
    {
      header: "View",
      style: { width: "70px" },
      className: "text-center",
      body: (r) => (
        <EditButton
          ariaLabel={`View ${r.id}`}
          iconClassName="ti ti-eye"
          onClick={() => openNote(r.id)}
          disabled={r.busy}
        />
      ),
    },
  ];
  const pageTitle = taskMode ? task.name || TITLE : entry?.screen?.name || TITLE;
  const meta = data.cust ? <span>{`${data.cust} - ${data.custName}`}</span> : null;
  const taskNote = taskMode ? data.note : null;

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle} meta={meta}>
        {!taskMode && (
          <div className="epp-mst-actions epp-ct-actions">
            <EppChangeLogButton
              screen="drcr_notercp"
              code={view?.id || ""}
              title={view?.id || ""}
              disabled={data.failed}
            />
            <div className="epp-ct-picker">
              <SDLReactSelect
                value={data.cust || ""}
                options={data.customers}
                onChange={pickCust}
                placeholder={`Customers (${data.customers.length})`}
                isDisabled={Boolean(busy) || data.failed}
                maxShown={200}
              />
            </div>
          </div>
        )}
      </EppPageHeader>

      {taskMode && (
        <EppTaskApproval
          task={task}
          closeOnly
          actionLabel="Authorize"
          getExtra={getExtra}
          onDecided={(next) => {
            onTaskChange?.(next);
            load(() => getDrcrNoteTask(task.id), "Unable to load the credit note.");
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          {data.failed ? (
            <div className="text-center text-muted py-5">Unable to load the credit notes. Please try again.</div>
          ) : taskNote ? (
            <NoteView
              note={taskNote}
              date={date}
              setDate={setDate}
              canDate={Boolean(data.canEdit) && !taskNote.confirmed && task.status === "O"}
              onSaveDate={saveDate}
              dr={task.status === "O" && !taskNote.confirmed ? dr : null}
              setDr={setDr}
              busy={busy}
              onPrint={() => print(taskNote.id)}
              sizes={data.sizes}
            />
          ) : (
            <>
              <SDLDataTable
                data={data.notes.map((r) => ({ ...r, busy: Boolean(busy) }))}
                columns={columns}
                dataKey="id"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage={
                  data.cust ? "No credit notes for this customer." : "Select a customer to see its credit notes."
                }
              />
              {data.cust && (
                <div className="epp-vnd-form-actions">
                  <CancelButton onClick={() => pickCust("")} disabled={Boolean(busy)} />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {view && (
        <EppModal
          title={`Credit Note - ${view.id}`}
          subtitle={view.custName}
          size="xl"
          busy={busy === "date"}
          onClose={() => !busy && setView(null)}
          footer={<CancelButton onClick={() => setView(null)} disabled={Boolean(busy)} />}
        >
          <NoteView
            note={view}
            date={date}
            setDate={setDate}
            canDate={Boolean(data.canEdit) && !view.confirmed}
            onSaveDate={saveDate}
            busy={busy}
            onPrint={() => print(view.id)}
            sizes={data.sizes}
          />
        </EppModal>
      )}
    </>
  );
};

/* A credit note as the old View popup shows it: its details, items, the return's taxes and the totals. */
const NoteView = ({ note, date, setDate, canDate, onSaveDate, dr, setDr, busy, onPrint, sizes }) => {
  const q = "col-lg-3 col-md-6";
  const ro = { disabled: true };
  const fields = [
    ["custText", "Customer", "formula", null, false, "col-lg-6 col-md-12", ro],
    ["id", "Credit Note", "formula", null, false, q, ro],
    ["statusText", "Status", "formula", null, false, q, ro],
    ["returnNo", "Return No", "formula", null, false, q, ro],
    ["invoiceNo", "Invoice No", "formula", null, false, q, ro],
    ["itemSer", "Item Series", "formula", null, false, q, ro],
    ["crTerm", "Credit Terms", "formula", null, false, q, ro],
    ["createdBy", "Created By", "formula", null, false, q, ro],
    ...(note.confirmed
      ? [
          ["approvedBy", "Approved By", "formula", null, false, q, ro],
          ["date", "Transaction Date", "formula", null, false, q, ro],
          ["drNote", "Customer Debit Note", "formula", null, false, q, ro],
          ["drDate", "Debit Note Date", "formula", null, false, q, ro],
        ]
      : []),
    ["remarks", "Remarks", "formula", null, false, "col-lg-6 col-md-12", ro],
  ];
  const values = { ...note, custText: `${note.cust} - ${note.custName}` };
  const lineColumns = [
    { field: "item", header: "Item" },
    { field: "unit", header: "Unit", style: { width: "7%" } },
    { field: "qty", header: "Quantity", style: { width: "10%" }, ...right },
    { field: "rate", header: "Rate", style: { width: "10%" }, ...right, body: (r) => money(r.rate) },
    { field: "amount", header: "Amount", style: { width: "11%" }, ...right, body: (r) => money(r.amount) },
    { field: "scheme", header: "Scheme Disc", style: { width: "10%" }, ...right, body: (r) => money(r.scheme) },
    { field: "tax", header: "Tax Amt", style: { width: "10%" }, ...right, body: (r) => money(r.tax) },
    { field: "net", header: "Net Amt", style: { width: "11%" }, ...right, body: (r) => money(r.net) },
  ];
  return (
    <>
      <VendorGrid fields={fields} values={values} setField={() => {}} errors={{}} disabled idPrefix="epp-dcn" />
      {!note.confirmed && (
        <div className="row g-3 mt-0 align-items-end">
          <div className="col-lg-3 col-md-6">
            <VendorGrid
              fields={[["date", "Transaction Date", "date", null, true, "col-12"]]}
              values={{ date: date.value }}
              setField={(n, v) => setDate({ value: v || "", error: "" })}
              errors={{ date: date.error }}
              disabled={!canDate || Boolean(busy)}
              idPrefix="epp-dcn-date"
            />
          </div>
          {canDate && (
            <div className="col-lg-3 col-md-6">
              <SaveButton onClick={onSaveDate} isSubmitting={busy === "date"} disabled={Boolean(busy)}>
                Save Date
              </SaveButton>
            </div>
          )}
        </div>
      )}
      <h6 className="epp-rcp-head">
        Items ({note.lines.length})
        <Badge text={note.statusText} className={`ms-2 ${STATUS_BADGE[note.confirmed]}`} />
      </h6>
      <SDLDataTable
        data={note.lines.map((r, i) => ({ ...r, key: i }))}
        columns={lineColumns}
        dataKey="key"
        tableStyle={{ width: "100%", tableLayout: "fixed" }}
        emptyMessage="No items."
      />
      <div className="epp-rcp-totals epp-dcn-totals">
        {Number(note.scheme) > 0 && (
          <span>
            Less : Scheme Discount <b>{money(note.scheme)}</b>
          </span>
        )}
        {note.taxes.map((t) => (
          <span key={t.descr}>
            {t.descr} on {money(t.on)} <b>{money(t.amount)}</b>
          </span>
        ))}
        <span>
          Gross Amount <b>{money(note.gross)}</b>
        </span>
        <span>
          Round Amount <b>{money(note.round)}</b>
        </span>
        <span>
          Net Amount <b>{money(note.net)}</b>
        </span>
      </div>
      {dr && (
        <div className="mt-2">
          <VendorGrid
            fields={[
              ["drNote", "Customer Debit Note", "text", null, false, "col-lg-6 col-md-6"],
              ["drDate", "Date", "date", null, false, "col-lg-3 col-md-6"],
            ]}
            values={dr}
            setField={(n, v) => setDr((p) => ({ ...p, [n]: v ?? "", errors: {} }))}
            errors={dr.errors}
            disabled={Boolean(busy)}
            sizes={{ drNote: sizes?.drNote }}
            idPrefix="epp-dcn-dr"
          />
          <div className="form-text">Saved with the authorization.</div>
        </div>
      )}
      {note.confirmed && (
        <div className="epp-vnd-form-actions">
          <PrintButton onClick={onPrint} busy={busy === "print"} disabled={Boolean(busy)} />
        </div>
      )}
    </>
  );
};

export default EppDrcrNoteList;
