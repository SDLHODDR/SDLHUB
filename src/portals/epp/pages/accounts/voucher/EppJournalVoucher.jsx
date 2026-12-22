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
  deleteJournalLine,
  getJournal,
  getJournalAcct,
  getJournalParties,
  openJournalDoc,
  openJournalPrint,
  saveJournal,
  saveJournalLine,
  sendJournal,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { codeText, isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Journal Voucher";
const YES_NO = [
  { value: "Y", label: "Yes" },
  { value: "N", label: "No" },
];
const DR_CR = [
  { value: "D", label: "Debit" },
  { value: "C", label: "Credit" },
];
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success", R: "bg-info" };

/** Options from the server for a key (a sundry type's parties / an account's cost centres + analyses). */
const useRemote = (key, load, pick, context) => {
  const [state, setState] = useState({ key: "", data: null });
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    load(key)
      .then((res) => active && setState({ key, data: pick(ok(res, `Unable to load the ${context}.`)) }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: `Unable to load the ${context}.` });
        setState({ key, data: pick({}) });
      });
    return () => {
      active = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- load / pick are fixed per use
  if (!key) return { data: pick({}), loading: false };
  return { data: state.key === key ? state.data : pick({}), loading: state.key !== key };
};

/** Options with the row's own value added when it isn't listed (e.g. no longer active). */
const withKept = (options, value, label) =>
  value && !options.some((o) => o.value === value) ? [...options, { value, label: label || value }] : options;

/** Adds or changes a line of the voucher: `row` null = new. */
const LineModal = ({ voucher, page, row, onSaved, onClose }) => {
  const [f, bindForm] = useCoaForm(
    row
      ? { type: row.type, code: row.code, acct: row.acct, cctr: row.cctr, anal: row.anal || "", drcr: row.drcr, amount: amountInput(row.amount), remarks: row.remarks }
      : { type: "", code: "", acct: "", cctr: "", anal: "", drcr: "", amount: "", remarks: "" },
    (v) => {
      const e = {
        ...requireFields(v, {
          type: "Please select the sundry type.",
          code: "Please select the sundry name.",
          acct: "Please select the account.",
          cctr: "Please select the cost centre.",
          drcr: "Please select Debit or Credit.",
          amount: "Please enter the amount.",
        }),
        ...amountErrors(v, { amount: "amount" }),
      };
      if (!e.amount && !(Number(String(v.amount).replace(/,/g, "")) > 0)) e.amount = "The amount must be more than zero.";
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const parties = useRemote(v.type, getJournalParties, (d) => d.parties || [], "parties");
  const acct = useRemote(v.acct, getJournalAcct, (d) => ({ cctrs: d.cctrs || [], analyses: d.analyses || [] }), "cost centres");
  const sameAcct = row && v.acct === row.acct;
  const partyOptions = row && v.type === row.type ? withKept(parties.data, row.code, row.party) : parties.data;
  const cctrOptions = sameAcct ? withKept(acct.data.cctrs, row.cctr, codeText(row.cctr, row.cctrName)) : acct.data.cctrs;
  const analOptions = sameAcct ? withKept(acct.data.analyses, row.anal, row.analName) : acct.data.analyses;

  const setField = (name, value) => {
    if ((name === "type" || name === "acct") && value === v[name]) return;
    f.setField(name, value);
    // A new sundry type / account: its party / cost centre and analysis are picked again (the row's when going back to its own).
    if (name === "type") f.setField("code", row && value === row.type ? row.code : "");
    if (name === "acct") {
      f.setField("cctr", row && value === row.acct ? row.cctr : "");
      f.setField("anal", row && value === row.acct ? row.anal || "" : "");
    }
  };

  return (
    <EppModal
      title={row ? "Change Line" : "Add Line"}
      subtitle={`Journal voucher ${voucher.id}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() => f.save((values) => saveJournalLine({ ...values, tranId: voucher.id, id: row?.id || "" }), onSaved)}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-jvl"
          fields={[
            ["type", "Sundry Type", "select", page.sundryTypes, true, "col-md-5"],
            ["code", "Sundry Name", "select", partyOptions, true, "col-md-7", { loading: parties.loading, disabled: !v.type }],
            ["acct", "A/C", "select", pickable(page.accounts, row?.acct), true, "col-md-7"],
            ["cctr", "Cost Center", "select", cctrOptions, true, "col-md-5", { loading: acct.loading, disabled: !v.acct }],
            ["anal", "Analysis", "select", analOptions, false, "col-md-5", { loading: acct.loading, disabled: !v.acct }],
            ["drcr", "Debit / Credit", "select", DR_CR, true, "col-md-3 col-6"],
            ["amount", "Amount", "number", null, true, "col-md-4 col-6"],
            ["remarks", "Remarks", "text", null, false, "col-12"],
          ]}
          values={v}
          setField={setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ amount: 18, remarks: 60 }}
        />
      </div>
    </EppModal>
  );
};

/** The voucher's header: date, reversal, remarks and document. `voucher` null = a new voucher. */
const HeaderForm = ({ page, voucher, readOnly, onSaved, onNew }) => {
  const ctx = page.context;
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const [f, bindForm] = useCoaForm(
    voucher
      ? { date: voucher.date, reversible: voucher.reversible, revDate: voucher.revDate, autoRev: voucher.autoRev, remarks: voucher.remarks }
      : { date: ctx.today, reversible: "N", revDate: "", autoRev: "N", remarks: "" },
    (v) => ({
      ...requireFields(v, {
        date: "Please enter the voucher date.",
        reversible: "Please select whether it is reversible.",
        autoRev: "Please select whether it reverses by itself.",
        remarks: "Please enter the remarks.",
      }),
      ...(v.reversible === "Y" && !v.revDate ? { revDate: "Please enter the reversal date." } : {}),
      ...(v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)
        ? { date: `The voucher date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.` }
        : {}),
      ...(v.reversible === "Y" && v.revDate && v.date && v.revDate < v.date ? { revDate: "The reversal date can't be before the voucher date." } : {}),
    }),
    TITLE,
  );
  const disabled = readOnly || f.saving;

  const openDoc = () => openJournalDoc(voucher.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to open the document." }));

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save(
          (values) => saveJournal({ ...values, revDate: values.reversible === "Y" ? values.revDate : "", id: voucher?.id || "" }, file),
          (data) => {
            setFile(null);
            if (fileRef.current) fileRef.current.value = "";
            onSaved(data);
          },
        );
      }}
    >
      <VendorGrid
        idPrefix="epp-jv"
        fields={[
          ["date", "Date", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["reversible", "Reversible", "select", YES_NO, true, "col-lg-3 col-md-4 col-sm-6"],
          ["revDate", "Reversal Date", "date", null, f.values.reversible === "Y", "col-lg-3 col-md-4 col-sm-6", { disabled: f.values.reversible !== "Y" }],
          ["autoRev", "Auto Reversible", "select", YES_NO, true, "col-lg-3 col-md-4 col-sm-6"],
          ["remarks", "Remarks", "text", null, true, "col-lg-12"],
        ]}
        values={f.values}
        setField={(name, value) => {
          f.setField(name, value);
          if (name === "reversible" && value !== "Y") f.setField("revDate", "");
        }}
        errors={f.errors}
        disabled={disabled}
        sizes={{ remarks: 60 }}
      />
      <div className="row g-3 mt-0">
        <div className="col-lg-6">
          <label className="form-label d-block" htmlFor={readOnly ? undefined : "epp-jv-document"}>
            Document
          </label>
          {!readOnly && (
            <input
              id="epp-jv-document"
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
              View the document
            </button>
          )}
          {voucher?.docSaved && !voucher.hasDoc && <div className="form-text">The document was attached in the old EPP; it opens there.</div>}
          {!readOnly && !voucher?.docSaved && <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB.</div>}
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

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const JournalBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getJournal's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [line, setLine] = useState(null); // null | "new" | row
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getJournal(id), "Unable to load the journal vouchers.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((k) => k + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the journal vouchers." });
      setPage((p) => p || { failed: true });
    } finally {
      if (mine === seq.current) setLoadingId("");
    }
  };

  useEffect(() => {
    load(task?.tranCode || ""); // eslint-disable-line react-hooks/set-state-in-effect
  }, [task?.tranCode]);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} menu="Voucher" />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the journal vouchers. Please reload the page.</div>
        </div>
      </>
    );
  }

  const voucher = page.voucher || null;
  const readOnly = Boolean(task) || (voucher ? !voucher.editable : page.access !== "edit");
  const lines = voucher?.lines || [];
  const diff = voucher ? (Number(voucher.dr) || 0) - (Number(voucher.cr) || 0) : 0;

  const onSaved = (data) => {
    setPage(data);
    setFormKey((k) => k + 1);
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
      handleError(error, { context: TITLE, fallback });
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const sure = await confirmAction("Send for authorization?", `Journal voucher ${voucher.id} (${money(voucher.dr)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (sure) act(() => sendJournal(voucher.id), "Unable to send the voucher for authorization.");
  };

  const removeLine = async (row) => {
    const sure = await confirmAction("Remove this line?", `${codeText(row.acct, row.acctName)}: ${row.drcr === "D" ? "Dr" : "Cr"} ${money(row.amount)}`);
    if (sure) act(() => deleteJournalLine(voucher.id, row.id), "Unable to remove the line.");
  };

  const print = () => openJournalPrint(voucher.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to make the print." }));

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    {
      field: "party",
      header: "Sundry",
      body: (r) => (
        <>
          <div>{r.party || "-"}</div>
          <div className="text-muted small">{r.typeName || r.type}</div>
        </>
      ),
    },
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
    { field: "cctr", header: "Cost Center", style: { width: "14%" }, body: (r) => codeText(r.cctr, r.cctrName) },
    { field: "anal", header: "Analysis", style: { width: "12%" }, body: (r) => (r.anal ? r.analName || r.anal : "-") },
    { header: "Debit", alignHeader: "right", style: { width: "12%" }, className: "text-end text-nowrap", body: (r) => (r.drcr === "D" ? money(r.amount) : "") },
    { header: "Credit", alignHeader: "right", style: { width: "12%" }, className: "text-end text-nowrap", body: (r) => (r.drcr === "C" ? money(r.amount) : "") },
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
            <h4>{TITLE}</h4>
          </div>
          <BreadcrumbNav items={[{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || TITLE }]} />
        </div>
      ) : (
        <SetupHeader entry={entry} title={TITLE} menu="Voucher" />
      )}
      {task && (
        <div className="alert alert-info d-flex gap-2 align-items-start">
          <i className="ti ti-info-circle mt-1" />
          <div>Journal vouchers are authorized and posted in the old EPP for now. Please authorize this one there.</div>
        </div>
      )}
      <div className="card">
        <div className="card-body">
          <div className="d-flex flex-wrap gap-2 align-items-start justify-content-between mb-3">
            <h5 className="mb-0">
              {voucher ? `Voucher ${voucher.id}` : "New Journal Voucher"}
              <span className="text-muted fw-normal ms-2 small">
                {page.context.year} · Site {page.context.site}
              </span>
              {voucher && <Badge text={voucher.statusText} className={`ms-2 ${STATUS_BADGE[voucher.status] || "bg-secondary"}`} />}
            </h5>
            {!task && (
              <div className="d-flex flex-wrap gap-2 align-items-end epp-jv-pick">
                <div className="flex-grow-1">
                  <VendorGrid
                    idPrefix="epp-jv-pick"
                    fields={[["id", "Open a voucher", "select", page.vouchers, false, "col-12", { loading: Boolean(loadingId) }]]}
                    values={{ id: voucher?.id || "" }}
                    setField={(_n, value) => (value ? load(value) : load(""))}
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
          {!voucher && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a voucher to see it.</p>
          ) : (
            <HeaderForm key={`${voucher?.id || "new"}/${formKey}`} page={page} voucher={voucher} readOnly={readOnly} onSaved={onSaved} onNew={() => load("")} />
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
              emptyMessage={readOnly ? "No lines." : "No lines yet. Add the voucher's debit and credit lines."}
            />
            <div className="epp-jv-totals">
              <div>
                <span className="text-muted">Total Debit</span>
                <strong>{money(voucher.dr)}</strong>
              </div>
              <div>
                <span className="text-muted">Total Credit</span>
                <strong>{money(voucher.cr)}</strong>
              </div>
              <div className={Math.abs(diff) > 0.001 ? "text-danger" : "text-success"}>
                <span className="text-muted">Difference</span>
                <strong>{money(Math.abs(diff))}</strong>
              </div>
            </div>
            {!readOnly && voucher.status !== "T" && (
              <div className="d-flex flex-column align-items-center gap-1 mt-3">
                <button type="button" className="btn btn-warning" onClick={send} disabled={busy || !voucher.canSend}>
                  {busy ? "Processing..." : "Send for Authorization"}
                </button>
                {!voucher.canSend && <div className="form-text">Debit and credit must be equal (and not zero) to send it.</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {line && voucher && (
        <LineModal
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
 * EPP > Accounts > Voucher > Journal Voucher (old journal.php): a site's journal vouchers of the
 * EPP year. Save the date, reversal and remarks (and a document), add the debit / credit lines,
 * then Send for Authorization once they balance. Authorizing and posting are done in the old EPP;
 * opened from its task, the voucher shows read-only.
 */
const EppJournalVoucher = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <JournalBody key={version} entry={entry} task={task} />;
};

export default EppJournalVoucher;
