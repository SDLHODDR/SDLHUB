import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  deleteMiscNoteLine,
  getMiscNote,
  getMiscNoteAcct,
  getMiscNoteParties,
  getMiscNoteParty,
  openMiscNoteDoc,
  saveMiscNote,
  saveMiscNoteLine,
  sendMiscNote,
} from "../../../services/eppPaymentService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker, VoucherMeta } from "../voucher/VoucherHeader";
import VoucherTable from "../voucher/VoucherTable";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { codeText, isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import { useRemote, withKept } from "../voucher/voucherUtils";
import { STATUS_BADGE, num } from "./paymentUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const KINDS = {
  D: { title: "Misc Debit Note", noun: "debit note", details: "Debit Note Details" },
  C: { title: "Misc Credit Note - Supplier", noun: "credit note", details: "Credit Note Details" },
};

/** Adds or changes a line: an account of the sundry type Others, its cost centre and analysis, the amount. `row` null = new. */
const LineModal = ({ kind, note, page, row, onSaved, onClose }) => {
  const K = KINDS[kind];
  const [f, bindForm] = useCoaForm(
    row ? { acct: row.acct, cctr: row.cctr, anal: row.anal || "", amount: amountInput(row.amount) } : { acct: "", cctr: "", anal: "", amount: "" },
    (v) => {
      const e = {
        ...requireFields(v, { acct: "Please select the account.", cctr: "Please select the cost centre.", amount: "Please enter the amount." }),
        ...amountErrors(v, { amount: "amount" }, { negative: ["amount"] }),
      };
      if (!e.amount && num(v.amount) === 0) e.amount = "The amount can't be zero.";
      return e;
    },
    K.title,
  );
  const v = f.values;
  const acct = useRemote(v.acct, (a) => getMiscNoteAcct(kind, a), (d) => ({ cctrs: d.cctrs || [], analyses: d.analyses || [] }), "cost centres", K.title);
  const sameAcct = row && v.acct === row.acct;
  const cctrOptions = sameAcct ? withKept(acct.data.cctrs, row.cctr, codeText(row.cctr, row.cctrName)) : acct.data.cctrs;
  const analOptions = sameAcct ? withKept(acct.data.analyses, row.anal, row.analName) : acct.data.analyses;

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
      title={row ? "Change Detail" : "Add Detail"}
      subtitle={`${K.title} ${note.id}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() => f.save((values) => saveMiscNoteLine(kind, { ...values, tranId: note.id, id: row?.id || "" }), onSaved)}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-mnl"
          fields={[
            ["acct", "A/c Code", "select", pickable(page.lineAccounts, row?.acct), true, "col-md-6"],
            ["cctr", "Cost Center", "select", cctrOptions, true, "col-md-6", { loading: acct.loading, disabled: !v.acct }],
            ["anal", "A/c Analysis", "select", analOptions, false, "col-md-6", { loading: acct.loading, disabled: !v.acct }],
            ["amount", "Amount", "text", null, true, "col-md-6"],
          ]}
          values={v}
          setField={setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ amount: 18 }}
        />
        <div className="form-text mt-2">The amount may be negative (taken off the note).</div>
      </div>
    </EppModal>
  );
};

/** The note's documents: its own, and for a debit note made from travel bills, the bills' documents. */
const NoteDocs = ({ kind, note }) => {
  const docs = note?.docs || [];
  if (!docs.length) return null;
  const open = (d) =>
    openMiscNoteDoc(kind, note.id, d.n).catch((error) => handleError(error, { context: KINDS[kind].title, fallback: "Unable to open the document." }));
  return (
    <div className="d-flex flex-column align-items-start gap-1 mt-1">
      {docs.map((d) =>
        d.available ? (
          <button key={d.n} type="button" className="btn btn-link btn-sm p-0" onClick={() => open(d)}>
            <i className="ti ti-file-download me-1" />
            {d.travel ? "Travel bill: " : "View "}
            {d.name}
          </button>
        ) : (
          <div key={d.n} className="form-text">
            {d.travel ? "Travel bill: " : ""}
            {d.name}: attached in the old EPP; it opens there.
          </div>
        ),
      )}
    </div>
  );
};

/** The note's header: date, party, division, the party's account / cost centre, remark, document. `note` null = a new note. */
const HeaderForm = ({ kind, page, note, readOnly, onSaved, onNew }) => {
  const K = KINDS[kind];
  const ctx = page.context;
  const n = note;
  const oneType = page.sundryTypes.length === 1 ? page.sundryTypes[0].value : "";
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const [f, bindForm] = useCoaForm(
    n
      ? { date: n.date, type: n.type, code: n.code, divsn: n.divsn, acct: n.acct, cctr: n.cctr, remarks: n.remarks }
      : { date: ctx.today, type: oneType || "S", code: "", divsn: "", acct: "", cctr: "", remarks: "" },
    (v) => ({
      ...requireFields(v, {
        date: "Please enter the date.",
        type: "Please select the sundry type.",
        code: oneType ? "Please select the supplier." : "Please select the sundry name.",
        acct: "Please select the account.",
        cctr: "Please select the cost centre.",
      }),
      ...(v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)
        ? { date: `The date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.` }
        : {}),
    }),
    K.title,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;

  const parties = useRemote(v.type, (t) => getMiscNoteParties(kind, t), (d) => d.parties || [], "parties", K.title);
  const acct = useRemote(v.acct, (a) => getMiscNoteAcct(kind, a), (d) => d.cctrs || [], "cost centres", K.title);
  const partyKey = v.type && v.code ? `${v.type}|${v.code}` : "";
  const party = useRemote(partyKey, (key) => getMiscNoteParty(kind, ...key.split("|")), (d) => d.info || null, "party's account", K.title);

  // A party picked here: its own account and cost centre are filled in once they arrive (old getSundryAcctCctr).
  const fillFor = useRef("");
  useEffect(() => {
    if (!party.ready || fillFor.current !== partyKey) return;
    fillFor.current = "";
    if (party.data?.acct) {
      f.setField("acct", party.data.acct);
      f.setField("cctr", party.data.cctr || "");
    }
  }, [party.ready, partyKey]); // eslint-disable-line react-hooks/exhaustive-deps -- f.setField is stable enough here

  const setField = (name, value) => {
    if ((name === "type" || name === "code" || name === "acct") && value === v[name]) return;
    f.setField(name, value);
    if (name === "type") f.setField("code", n && value === n.type ? n.code : "");
    if (name === "code") fillFor.current = value && !(n && v.type === n.type && value === n.code) ? `${v.type}|${value}` : "";
    if (name === "acct") f.setField("cctr", n && value === n.acct ? n.cctr : "");
  };

  const partyOptions = n && v.type === n.type ? withKept(parties.data, n.code, n.party) : parties.data;
  const cctrOptions = n && v.acct === n.acct ? withKept(acct.data, n.cctr, codeText(n.cctr, n.cctrName)) : acct.data;

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save(
          (values) => saveMiscNote(kind, { ...values, id: n?.id || "" }, file),
          (data) => {
            setFile(null);
            if (fileRef.current) fileRef.current.value = "";
            onSaved(data);
          },
        );
      }}
    >
      <VendorGrid
        idPrefix="epp-mn"
        fields={[
          ["date", "Date", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ...(oneType ? [] : [["type", "Sundry Type", "select", page.sundryTypes, true, "col-lg-3 col-md-4 col-sm-6"]]),
          [
            "code",
            oneType ? "Supplier" : "Sundry Name",
            "select",
            partyOptions,
            true,
            oneType ? "col-lg-9 col-md-8" : "col-lg-6 col-md-4",
            { loading: parties.loading, disabled: !v.type },
          ],
          ["divsn", "Division", "select", pickable(page.divisions, n?.divsn), false, "col-lg-3 col-md-4 col-sm-6"],
          ["acct", "A/c", "select", pickable(page.accounts, n?.acct), true, "col-lg-5 col-md-8"],
          ["cctr", "Cost Center", "select", cctrOptions, true, "col-lg-4 col-md-6", { loading: acct.loading, disabled: !v.acct }],
          ["remarks", "Remark", "text", null, false, "col-lg-6"],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ remarks: 100 }}
      />
      <div className="row g-3 mt-0">
        <div className="col-lg-6">
          <label className="form-label d-block" htmlFor={readOnly ? undefined : "epp-mn-document"}>
            Document
          </label>
          {!readOnly && (
            <input
              id="epp-mn-document"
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
          <NoteDocs kind={kind} note={n} />
          {!readOnly && (
            <div className="form-text">
              PDF, Word, Excel, JPG or PNG, up to 2 MB{n?.docs?.some((d) => !d.travel) ? ". A new one replaces it." : "."}
            </div>
          )}
          {readOnly && !n?.docs?.length && <div className="form-text">No document.</div>}
        </div>
      </div>
      {(!readOnly || (n && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(n)} />}
          {n && onNew && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** The page for one kind, EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const NoteBody = ({ kind, entry, task }) => {
  const K = KINDS[kind];
  const [page, setPage] = useState(null); // getMiscNote's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [popup, setPopup] = useState(null); // null | { line: row | null }
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getMiscNote(kind, id), "Unable to load the notes.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((x) => x + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: K.title, fallback: "Unable to load the notes." });
      setPage((prev) => prev || { failed: true });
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
  }, [task?.tranCode]); // eslint-disable-line react-hooks/exhaustive-deps -- load is fixed per kind

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={K.title} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the notes. Please reload the page.</div>
        </div>
      </>
    );
  }

  const note = page.note || null;
  const readOnly = Boolean(task) || (note ? !note.editable : page.access !== "edit");
  const lines = note?.lines || [];
  const Noun = K.noun.charAt(0).toUpperCase() + K.noun.slice(1);

  const onSaved = (data) => {
    setPage(data);
    setFormKey((x) => x + 1);
    setPopup(null);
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
      handleError(error, { context: K.title, fallback });
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const sure = await confirmAction("Send for authorization?", `${Noun} ${note.id} (${money(note.amount)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (sure) act(() => sendMiscNote(kind, note.id), "Unable to send the note for authorization.");
  };

  const removeLine = async (row) => {
    const sure = await confirmAction("Remove this detail?", `${codeText(row.acct, row.acctName)}: ${money(row.amount)}.`);
    if (sure) act(() => deleteMiscNoteLine(kind, note.id, row.id), "Unable to remove the detail.");
  };

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "acct", header: "A/c Description", body: (r) => codeText(r.acct, r.acctName) },
    { field: "cctr", header: "Cost Center", body: (r) => codeText(r.cctr, r.cctrName) },
    { field: "anal", header: "Analysis", body: (r) => (r.anal ? codeText(r.anal, r.analName) : "-") },
    { header: "Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.amount) },
    ...(readOnly
      ? []
      : [
          {
            header: "",
            style: { width: "96px" },
            body: (r) => (
              <SDLActionButtons
                row={r}
                actions={[
                  { key: "edit", label: "Change this detail", onClick: (row) => setPopup({ line: row }) },
                  { key: "delete", label: "Remove this detail", onClick: removeLine },
                ]}
              />
            ),
          },
        ]),
  ];

  return (
    <>
      <SetupHeader
        entry={task ? null : entry}
        title={K.title}
        meta={<VoucherMeta voucher={note} context={page.context} badges={STATUS_BADGE} label={Noun} />}
        noteIcon={note?.otherPage || (note && !note.editable && !note.confirmed) ? "ti-alert-triangle" : undefined}
        note={
          task
            ? `${Noun}s are authorized and posted in the old EPP for now. Please authorize this one there.`
            : note?.confirmed
              ? `Authorized${note.confDate ? ` on ${note.confDate}` : ""}. It can't be changed any more. The note prints in the old EPP.`
              : note?.otherPage
                ? `This ${K.noun} was made by another page (e.g. travel bills); it can't be changed here.`
                : note?.status === "T" && !readOnly
                  ? "Awaiting authorization. Changing it takes it back to New; send it again afterwards."
                  : note && !note.editable
                    ? `This ${K.noun} is of another year or can't be changed; it shows read-only.`
                    : null
        }
      >
        {!task && (
          <VoucherPicker value={note?.id} options={page.notes} onPick={pickVoucher} loading={Boolean(loadingId)} disabled={busy} placeholder={`Open a ${K.noun}`} />
        )}
        {!task && <EppViewToggle view={view} onToggle={() => setView(view === "table" ? "form" : "table")} disabled={busy} />}
      </SetupHeader>
      {view === "table" && !task ? (
        <VoucherTable
          kind={kind === "C" ? "mc" : "md"}
          onOpen={pickVoucher}
          canEdit={page.access === "edit"}
          context={K.title}
        />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!note && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a {K.noun} to see it.</p>
          ) : (
            <HeaderForm
              key={`${note?.id || "new"}/${formKey}`}
              kind={kind}
              page={page}
              note={note}
              readOnly={readOnly}
              onSaved={onSaved}
              onNew={task ? null : () => load("")}
            />
          )}
        </div>
      </div>

      {note && (
        <div className="card">
          <div className="card-body">
            <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
              <h5 className="mb-0">
                {K.details} ({lines.length})
              </h5>
              {!readOnly && (
                <button type="button" className="btn btn-primary" onClick={() => setPopup({ line: null })} disabled={busy}>
                  <i className="ti ti-plus me-1" />
                  Add Details
                </button>
              )}
            </div>
            <SDLDataTable
              data={lines}
              columns={columns}
              dataKey="id"
              rows={25}
              tableStyle={{ minWidth: "760px" }}
              emptyMessage={readOnly ? "No details." : "No details yet. Add the accounts this note is for."}
            />
            <div className="epp-jv-totals">
              <div>
                <span className="text-muted">Amount</span>
                <strong>{money(note.amount)}</strong>
              </div>
            </div>
            {!readOnly && note.status !== "T" && (
              <div className="d-flex flex-column align-items-center gap-1 mt-3">
                <button type="button" className="btn btn-warning" onClick={send} disabled={busy || !note.canSend}>
                  {busy ? "Processing..." : "Send for Authorization"}
                </button>
                {!note.canSend && <div className="form-text">Add the details (with an amount above zero) to send it.</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {popup && "line" in popup && note && (
        <LineModal kind={kind} note={note} page={page} row={popup.line} onSaved={onSaved} onClose={() => setPopup(null)} />
      )}
      </>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Payment > Misc Debit Note (old misc_dr_supplier.php) and Misc Credit Note -
 * Supplier (old misc_cr_supplier.php): a note to a supplier (debit notes: or a transporter).
 * Save the header (with its document), add the details, then Send for Authorization.
 * Authorizing and posting are done in the old EPP; opened from its task ("misc_dr_note_pay" /
 * "misc_cr_note_pay"), the note shows read-only.
 */
const EppMiscDebitNote = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <NoteBody key={`D/${version}`} kind="D" entry={entry} task={task} />;
};

export const EppMiscCreditNote = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <NoteBody key={`C/${version}`} kind="C" entry={entry} task={task} />;
};

export default EppMiscDebitNote;
