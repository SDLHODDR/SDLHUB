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
  deleteDirectPaymentLine,
  getDirectPayment,
  getDirectPaymentAcct,
  getDirectPaymentParties,
  getDirectPaymentParty,
  getDirectPaymentTax,
  openDirectPaymentDoc,
  openDirectPaymentPrint,
  saveDirectPayment,
  saveDirectPaymentLine,
  saveDirectPaymentRef,
  sendDirectPayment,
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
import { RefModal } from "./paymentParts";
import { STATUS_BADGE, fillFromParty, num, partyBankFields } from "./paymentUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Direct Payment";
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const BANK_FIELDS = partyBankFields(20);

/** Adds or changes an expense line: `row` null = new. The tax is worked out by the server as the amount / environment change. */
const LineModal = ({ payment, page, row, onSaved, onClose }) => {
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
    TITLE,
  );
  const v = f.values;
  const acct = useRemote(v.acct, (a) => getDirectPaymentAcct(a), (d) => ({ cctrs: d.cctrs || [], analyses: d.analyses || [] }), "cost centres", TITLE);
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
      return getDirectPaymentTax(payment.id, env, amount);
    },
    (d) => d.tax ?? "0.00",
    "tax",
    TITLE,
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
      subtitle={`${TITLE} ${payment.id}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() => f.save((values) => saveDirectPaymentLine({ ...values, tranId: payment.id, id: row?.id || "" }), onSaved)}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-dpl"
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

/** The payment's header: party and its bank, mode, our bank, reference, document. `payment` null = a new payment. */
const HeaderForm = ({ page, payment, readOnly, onSaved, onNew, onPrint, onChangeRef }) => {
  const ctx = page.context;
  const p = payment;
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const [f, bindForm] = useCoaForm(
    p
      ? {
          date: p.date, type: p.type, code: p.code, sundryBank: p.sundryBank, sundryBranch: p.sundryBranch, sundryIfsc: p.sundryIfsc,
          sundryAcno: p.sundryAcno, payMode: p.payMode, chqName: p.chqName, bank: p.bank, refNo: p.refNo, refDate: p.refDate,
          anal: p.anal, submitBy: p.submitBy, submitDate: p.submitDate, remarks: p.remarks,
        }
      : {
          date: ctx.today, type: "", code: "", sundryBank: "", sundryBranch: "", sundryIfsc: "", sundryAcno: "", payMode: "", chqName: "",
          bank: "", refNo: "", refDate: "", anal: "", submitBy: "", submitDate: "", remarks: "",
        },
    (v) => ({
      ...requireFields(v, {
        date: "Please enter the payment date.",
        type: "Please select the sundry type.",
        code: "Please select the sundry name.",
        payMode: "Please select the payment mode.",
        bank: "Please select the bank.",
        submitDate: "Please enter the document submitted date.",
      }),
      ...(v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)
        ? { date: `The payment date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.` }
        : {}),
    }),
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const ownType = p && v.type === p.type;

  const parties = useRemote(v.type, (t) => getDirectPaymentParties(t), (d) => d.parties || [], "parties", TITLE);
  const partyKey = v.type && v.code ? `${v.type}|${v.code}` : "";
  const party = useRemote(partyKey, (key) => getDirectPaymentParty(...key.split("|")), (d) => d.info || null, "party's details", TITLE);

  // A party picked here: its bank details and cheque name are filled in once they arrive.
  const fillFor = useRef("");
  useEffect(() => {
    if (!party.ready || fillFor.current !== partyKey) return;
    fillFor.current = "";
    fillFromParty(f.setField, party.data);
  }, [party.ready, partyKey]); // eslint-disable-line react-hooks/exhaustive-deps -- f.setField is stable enough here

  const setField = (name, value) => {
    if ((name === "type" || name === "code") && value === v[name]) return;
    f.setField(name, value);
    if (name === "type") f.setField("code", p && value === p.type ? p.code : "");
    if (name === "code") fillFor.current = value && !(p && v.type === p.type && value === p.code) ? `${v.type}|${value}` : "";
  };

  const partyOptions = ownType ? withKept(parties.data, p.code, p.party) : parties.data;
  const info = party.data;
  const openDoc = () => openDirectPaymentDoc(p.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to open the document." }));

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save(
          (values) => saveDirectPayment({ ...values, id: p?.id || "" }, file),
          (data) => {
            setFile(null);
            if (fileRef.current) fileRef.current.value = "";
            onSaved(data);
          },
        );
      }}
    >
      <VendorGrid
        idPrefix="epp-dp"
        fields={[
          ["date", "Date", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["type", "Sundry Type", "select", page.sundryTypes, true, "col-lg-3 col-md-4 col-sm-6"],
          ["code", "Sundry Name", "select", partyOptions, true, "col-lg-6 col-md-4", { loading: parties.loading, disabled: !v.type }],
          ...BANK_FIELDS.fields,
          ["payMode", "Payment Mode", "select", pickable(page.payModes, p?.payMode), true, "col-lg-3 col-md-4 col-sm-6"],
          ["chqName", "Cheque Name", "plain", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["bank", "Bank", "select", pickable(page.banks, p?.bank), true, "col-lg-6 col-md-4"],
          ["refNo", "Reference No", "text", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["refDate", "Reference Date", "date", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["anal", "A/c Analysis", "select", pickable(page.analyses, p?.anal), false, "col-lg-6 col-md-4"],
          ["submitBy", "Document Submitted By", "select", pickable(page.employees, p?.submitBy), false, "col-lg-3 col-md-4 col-sm-6"],
          ["submitDate", "Document Submitted On", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["remarks", "Remarks", "textarea", null, false, "col-lg-6"],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ ...BANK_FIELDS.sizes, chqName: 160, refNo: 20, remarks: 500 }}
      />
      {(info || p) && (
        <div className="epp-mv-facts mt-3">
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
          {p && (
            <>
              <div>
                <span className="text-muted">Amount</span>
                <strong>{money(p.amount)}</strong>
              </div>
              <div>
                <span className="text-muted">Tax</span>
                <strong>{money(p.tax)}</strong>
              </div>
              <div>
                <span className="text-muted">Net</span>
                <strong>{money(p.net)}</strong>
              </div>
            </>
          )}
        </div>
      )}
      <div className="row g-3 mt-0">
        <div className="col-lg-6">
          <label className="form-label d-block" htmlFor={readOnly ? undefined : "epp-dp-document"}>
            Document
          </label>
          {!readOnly && (
            <input
              id="epp-dp-document"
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
          {p?.hasDoc && (
            <button type="button" className="btn btn-link btn-sm p-0 mt-1" onClick={openDoc}>
              <i className="ti ti-file-download me-1" />
              View {p.docName || "the document"}
            </button>
          )}
          {p?.docSaved && !p.hasDoc && (
            <div className="form-text">{p.docName ? `${p.docName}: attached` : "Attached"} in the old EPP; it opens there.</div>
          )}
          {!readOnly && <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB{p?.docSaved ? ". A new one replaces it." : "."}</div>}
          {readOnly && !p?.docSaved && <div className="form-text">No document.</div>}
        </div>
      </div>
      {(!readOnly || onPrint || onChangeRef || (p && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(p)} />}
          {onChangeRef && (
            <button type="button" className="btn btn-outline-info" onClick={onChangeRef} disabled={f.saving}>
              <i className="ti ti-cash me-1" />
              Change Cheque No
            </button>
          )}
          {onPrint && (
            <button type="button" className="btn btn-outline-primary" onClick={onPrint} disabled={f.saving}>
              <i className="ti ti-printer me-1" />
              Print
            </button>
          )}
          {p && onNew && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const DirectBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getDirectPayment's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [popup, setPopup] = useState(null); // null | { line: row | null } | { ref: true }
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getDirectPayment(id), "Unable to load the payments.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((n) => n + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the payments." });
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
  }, [task?.tranCode]);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the payments. Please reload the page.</div>
        </div>
      </>
    );
  }

  const payment = page.payment || null;
  const readOnly = Boolean(task) || (payment ? !payment.editable : page.access !== "edit");
  const lines = payment?.lines || [];

  const onSaved = (data) => {
    setPage(data);
    setFormKey((n) => n + 1);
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
      handleError(error, { context: TITLE, fallback });
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const sure = await confirmAction("Send for authorization?", `${TITLE} ${payment.id} (${money(payment.net)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (sure) act(() => sendDirectPayment(payment.id), "Unable to send the payment for authorization.");
  };

  const removeLine = async (row) => {
    const sure = await confirmAction("Remove this line?", `${codeText(row.acct, row.acctName)}: ${money(row.net)}.`);
    if (sure) act(() => deleteDirectPaymentLine(payment.id, row.id), "Unable to remove the line.");
  };

  const print = () => openDirectPaymentPrint(payment.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to make the print." }));

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    {
      field: "acct",
      header: "A/C",
      body: (r) => (
        <>
          <div>{codeText(r.acct, r.acctName)}</div>
          <div className="text-muted small">
            {codeText(r.cctr, r.cctrName)}
            {r.anal ? ` · ${r.analName || r.anal}` : ""}
          </div>
        </>
      ),
    },
    {
      field: "env",
      header: "Tax Environment",
      body: (r) => (
        <>
          <div>{r.env ? r.envName || r.env : "-"}</div>
          {r.hsn && <div className="text-muted small">HSN {r.hsn}</div>}
        </>
      ),
    },
    { field: "remarks", header: "Remarks", body: (r) => r.remarks || "-" },
    { header: "Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.amount) },
    { header: "Tax", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.tax) },
    { header: "Net", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.net) },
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
                  { key: "edit", label: "Change this line", onClick: (row) => setPopup({ line: row }) },
                  { key: "delete", label: "Remove this line", onClick: removeLine },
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
        title={TITLE}
        meta={<VoucherMeta voucher={payment} context={page.context} badges={STATUS_BADGE} label="Payment" />}
        noteIcon={payment?.otherPage || (payment && !payment.editable && !payment.confirmed) ? "ti-alert-triangle" : undefined}
        note={
          task
            ? "Payments are authorized and posted in the old EPP for now. Please authorize this one there."
            : payment?.confirmed
              ? `Authorized${payment.confDate ? ` on ${payment.confDate}` : ""}. It can't be changed any more. The cheque, text file and letters print in the old EPP.`
              : payment?.otherPage
                ? "This payment was made by another page (another transaction type); it can't be changed here."
                : payment?.status === "T" && !readOnly
                  ? "Awaiting authorization. Changing it takes it back to New; send it again afterwards."
                  : payment && !payment.editable
                    ? "This payment is of another year or can't be changed; it shows read-only."
                    : null
        }
      >
        {!task && (
          <VoucherPicker
            value={payment?.id}
            options={page.payments}
            onPick={pickVoucher}
            loading={Boolean(loadingId)}
            disabled={busy}
            placeholder="Open a payment"
          />
        )}
        {!task && <EppViewToggle view={view} onToggle={() => setView(view === "table" ? "form" : "table")} disabled={busy} />}
      </SetupHeader>
      {view === "table" && !task ? (
        <VoucherTable kind="dp" onOpen={pickVoucher} canEdit={page.access === "edit"} context={TITLE} />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!payment && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a payment to see it.</p>
          ) : (
            <HeaderForm
              key={`${payment?.id || "new"}/${formKey}`}
              page={page}
              payment={payment}
              readOnly={readOnly}
              onSaved={onSaved}
              onNew={task ? null : () => load("")}
              onPrint={payment?.confirmed ? print : null}
              onChangeRef={!task && payment?.canChangeRef ? () => setPopup({ ref: true }) : null}
            />
          )}
        </div>
      </div>

      {payment && (
        <div className="card">
          <div className="card-body">
            <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
              <h5 className="mb-0">Expense Lines ({lines.length})</h5>
              {!readOnly && (
                <button type="button" className="btn btn-primary" onClick={() => setPopup({ line: null })} disabled={busy}>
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
              emptyMessage={readOnly ? "No lines." : "No lines yet. Add the expenses paid."}
            />
            <div className="epp-jv-totals">
              <div>
                <span className="text-muted">Amount</span>
                <strong>{money(payment.amount)}</strong>
              </div>
              <div>
                <span className="text-muted">Tax</span>
                <strong>{money(payment.tax)}</strong>
              </div>
              <div>
                <span className="text-muted">Net</span>
                <strong>{money(payment.net)}</strong>
              </div>
            </div>
            {!readOnly && payment.status !== "T" && (
              <div className="d-flex flex-column align-items-center gap-1 mt-3">
                <button type="button" className="btn btn-warning" onClick={send} disabled={busy || !payment.canSend}>
                  {busy ? "Processing..." : "Send for Authorization"}
                </button>
                {!payment.canSend && <div className="form-text">Add the lines (with a net above zero) to send it.</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {popup && "line" in popup && payment && (
        <LineModal payment={payment} page={page} row={popup.line} onSaved={onSaved} onClose={() => setPopup(null)} />
      )}
      {popup?.ref && payment && (
        <RefModal title={TITLE} payment={payment} onSave={saveDirectPaymentRef} onSaved={onSaved} onClose={() => setPopup(null)} />
      )}
      </>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Payment > Direct Payment (old payment_exp.php): a payment straight from one of
 * the site's banks for expenses (no bill booked first). Save the header (with its document), add
 * the expense lines, then Send for Authorization. Authorizing and posting are done in the old
 * EPP; opened from its task ("direct_pay"), the payment shows read-only.
 */
const EppDirectPayment = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <DirectBody key={version} entry={entry} task={task} />;
};

export default EppDirectPayment;
