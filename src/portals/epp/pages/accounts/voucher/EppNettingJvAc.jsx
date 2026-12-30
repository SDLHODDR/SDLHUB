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
  deleteNettingAcLine,
  getNettingAc,
  getNettingAcAcct,
  getNettingAcParties,
  openNettingAcDoc,
  saveNettingAc,
  saveNettingAcLine,
  sendNettingAc,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker, VoucherMeta } from "./VoucherHeader";
import VoucherTable from "./VoucherTable";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { codeText, isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import { useRemote, withKept } from "./voucherUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Netting Off JV - Ac";
const DR_CR = [
  { value: "C", label: "Credit" },
  { value: "D", label: "Debit" },
];
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success", R: "bg-info" };
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;
/** "-2000.000" -> "2,000.00 Cr". */
const balanceText = (v) => (num(v) ? `${money(Math.abs(num(v)))} ${num(v) > 0 ? "Dr" : "Cr"}` : "Nil");

/** Adds or changes a line of the voucher (the voucher's party): `row` null = new. */
const LineModal = ({ voucher, page, row, onSaved, onClose }) => {
  const [f, bindForm] = useCoaForm(
    row
      ? { acct: row.acct, cctr: row.cctr, anal: row.anal || "", drcr: row.drcr, amount: amountInput(row.amount), remarks: row.remarks }
      : { acct: "", cctr: "", anal: "", drcr: "", amount: "", remarks: "" },
    (v) => {
      const e = {
        ...requireFields(v, {
          acct: "Please select the account.",
          cctr: "Please select the cost centre.",
          drcr: "Please select Credit or Debit.",
          amount: "Please enter the amount.",
        }),
        ...amountErrors(v, { amount: "amount" }),
      };
      if (!e.amount && !(num(v.amount) > 0)) e.amount = "The amount must be more than zero.";
      return e;
    },
    TITLE,
  );
  const v = f.values;
  // One request per account for its options and the party's balance (the balance fills in the amount).
  const calls = useRef(new Map());
  const loadAcct = (acct) => {
    if (!calls.current.has(acct)) calls.current.set(acct, getNettingAcAcct(voucher.id, acct));
    return calls.current.get(acct);
  };
  const acct = useRemote(v.acct, loadAcct, (d) => ({ cctrs: d.cctrs || [], analyses: d.analyses || [], balance: d.balance ?? null }), "cost centres", TITLE);
  const sameAcct = row && v.acct === row.acct;
  const cctrOptions = sameAcct ? withKept(acct.data.cctrs, row.cctr, codeText(row.cctr, row.cctrName)) : acct.data.cctrs;
  const analOptions = sameAcct ? withKept(acct.data.analyses, row.anal, row.analName) : acct.data.analyses;
  const latest = useRef("");

  const setField = (name, value) => {
    if (name === "acct" && value === v.acct) return;
    f.setField(name, value);
    if (name !== "acct") return;
    // A new account: its cost centre / analysis are picked again (the row's when going back to its own).
    f.setField("cctr", row && value === row.acct ? row.cctr : "");
    f.setField("anal", row && value === row.acct ? row.anal || "" : "");
    latest.current = value;
    if (!value || (row && value === row.acct)) return;
    // As the old page: the amount becomes the party's balance on the account.
    loadAcct(value)
      .then((res) => {
        const bal = res?.data?.balance;
        if (latest.current === value && bal != null && num(bal)) f.setField("amount", amountInput(String(Math.abs(num(bal)).toFixed(2))));
      })
      .catch(() => {}); // shown by useRemote
  };

  return (
    <EppModal
      title={row ? "Change Line" : "Add Line"}
      subtitle={`Netting voucher ${voucher.id} · ${voucher.party}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() => f.save((values) => saveNettingAcLine({ ...values, tranId: voucher.id, id: row?.id || "" }), onSaved)}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-nal"
          fields={[
            ["acct", "A/C", "select", pickable(page.accounts, row?.acct), true, "col-md-7"],
            ["cctr", "Cost Center", "select", cctrOptions, true, "col-md-5", { loading: acct.loading, disabled: !v.acct }],
            ["anal", "Analysis", "select", analOptions, false, "col-md-5", { loading: acct.loading, disabled: !v.acct }],
            ["drcr", "Credit / Debit", "select", DR_CR, true, "col-md-3 col-6"],
            ["amount", "Amount", "number", null, true, "col-md-4 col-6"],
            ["remarks", "Remarks", "text", null, false, "col-12"],
          ]}
          values={v}
          setField={setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ amount: 18, remarks: 60 }}
        />
        {v.acct && acct.ready && acct.data.balance != null && (
          <div className="form-text mt-2 epp-na-balance">
            Balance of {voucher.party} on this account up to {isoText(voucher.date)}: <strong>{balanceText(acct.data.balance)}</strong>
          </div>
        )}
      </div>
    </EppModal>
  );
};

/** The voucher's head: date, remark, the party and document. `voucher` null = a new voucher. */
const HeaderForm = ({ page, voucher, readOnly, onSaved, onNew }) => {
  const ctx = page.context;
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const [f, bindForm] = useCoaForm(
    voucher
      ? { date: voucher.date, remarks: voucher.remarks, type: voucher.type, code: voucher.code }
      : { date: ctx.today, remarks: "", type: "", code: "" },
    (v) => ({
      ...requireFields(v, {
        date: "Please enter the voucher date.",
        remarks: "Please enter the remark.",
        type: "Please select the sundry type.",
        code: "Please select the sundry name.",
      }),
      ...(v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)
        ? { date: `The voucher date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.` }
        : {}),
    }),
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const parties = useRemote(v.type, getNettingAcParties, (d) => d.parties || [], "parties", TITLE);
  const partyOptions = voucher && v.type === voucher.type ? withKept(parties.data, voucher.code, voucher.party) : parties.data;
  const movesLines = voucher?.lines?.length > 0 && (v.type !== voucher.type || v.code !== voucher.code);

  const setField = (name, value) => {
    if (value === v[name]) return;
    f.setField(name, value);
    if (name === "type") f.setField("code", voucher && value === voucher.type ? voucher.code : "");
  };
  const openDoc = () => openNettingAcDoc(voucher.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to open the document." }));

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save(
          (values) => saveNettingAc({ ...values, id: voucher?.id || "" }, file),
          (data) => {
            setFile(null);
            if (fileRef.current) fileRef.current.value = "";
            onSaved(data);
          },
        );
      }}
    >
      <VendorGrid
        idPrefix="epp-na"
        fields={[
          ["date", "Date", "date", null, true, "col-lg-3 col-md-4"],
          ["remarks", "Remark", "text", null, true, "col-lg-9 col-md-8"],
          ["type", "Sundry Type", "select", page.sundryTypes, true, "col-lg-3 col-md-4"],
          ["code", "Sundry Name", "select", partyOptions, true, "col-lg-9 col-md-8", { loading: parties.loading, disabled: !v.type }],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ remarks: 60 }}
      />
      {movesLines && !readOnly && <div className="form-text text-warning mt-1">Saving moves the voucher&apos;s lines to the new party.</div>}
      <div className="row g-3 mt-0">
        <div className="col-lg-6">
          <label className="form-label d-block" htmlFor={readOnly ? undefined : "epp-na-document"}>
            Document
          </label>
          {!readOnly && (
            <input
              id="epp-na-document"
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
      {(!readOnly || (voucher && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(voucher)} />}
          {voucher && onNew && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const NettingAcBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getNettingAc's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [line, setLine] = useState(null); // null | "new" | row
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getNettingAc(id), "Unable to load the netting vouchers.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((k) => k + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the netting vouchers." });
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
          <div className="card-body text-center text-muted py-5">Unable to load the netting vouchers. Please reload the page.</div>
        </div>
      </>
    );
  }

  const voucher = page.voucher || null;
  const readOnly = Boolean(task) || (voucher ? !voucher.editable : page.access !== "edit");
  const lines = voucher?.lines || [];
  const diff = voucher ? num(voucher.dr) - num(voucher.cr) : 0;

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
    const sure = await confirmAction("Send for authorization?", `Netting voucher ${voucher.id} (${money(voucher.dr)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (sure) act(() => sendNettingAc(voucher.id), "Unable to send the voucher for authorization.");
  };

  const removeLine = async (row) => {
    const sure = await confirmAction("Remove this line?", `${codeText(row.acct, row.acctName)}: ${row.drcr === "D" ? "Dr" : "Cr"} ${money(row.amount)}`);
    if (sure) act(() => deleteNettingAcLine(voucher.id, row.id), "Unable to remove the line.");
  };

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    {
      field: "acct",
      header: "A/C",
      body: (r) => (
        <>
          <div>{codeText(r.acct, r.acctName)}</div>
          {r.remarks ? <div className="text-muted small">{r.remarks}</div> : null}
        </>
      ),
    },
    { field: "cctr", header: "Cost Center", style: { width: "16%" }, body: (r) => codeText(r.cctr, r.cctrName) },
    { field: "anal", header: "Analysis", style: { width: "14%" }, body: (r) => (r.anal ? r.analName || r.anal : "-") },
    { header: "Debit", alignHeader: "right", style: { width: "13%" }, className: "text-end text-nowrap", body: (r) => (r.drcr === "D" ? money(r.amount) : "") },
    { header: "Credit", alignHeader: "right", style: { width: "13%" }, className: "text-end text-nowrap", body: (r) => (r.drcr === "C" ? money(r.amount) : "") },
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
      <SetupHeader
        entry={task ? null : entry}
        title={TITLE}
        meta={<VoucherMeta voucher={voucher} context={page.context} badges={STATUS_BADGE} />}
        note={
          task
            ? "Netting vouchers are authorized and posted in the old EPP for now. Please authorize this one there."
            : voucher?.confirmed
              ? "Authorized. It can't be changed any more."
              : voucher?.status === "T" && !readOnly
                ? "Awaiting authorization. Changing it takes it back to New; send it again afterwards."
                : null
        }
      >
        {!task && <VoucherPicker value={voucher?.id} options={page.vouchers} onPick={pickVoucher} loading={Boolean(loadingId)} disabled={busy} />}
        {!task && <EppViewToggle view={view} onToggle={() => setView(view === "table" ? "form" : "table")} disabled={busy} />}
      </SetupHeader>
      {view === "table" && !task ? (
        <VoucherTable kind="na" onOpen={pickVoucher} canEdit={page.access === "edit"} context={TITLE} />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!voucher && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a voucher to see it.</p>
          ) : (
            <HeaderForm
              key={`${voucher?.id || "new"}/${formKey}`}
              page={page}
              voucher={voucher}
              readOnly={readOnly}
              onSaved={onSaved}
              onNew={task ? null : () => load("")}
            />
          )}
        </div>
      </div>

      {voucher && (
        <div className="card">
          <div className="card-body">
            <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
              <h5 className="mb-0">
                Lines ({lines.length})<span className="text-muted fw-normal ms-2 small">{voucher.party}</span>
              </h5>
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
              tableStyle={{ minWidth: "800px" }}
              emptyMessage={readOnly ? "No lines." : "No lines yet. Add the accounts to net off; the party's balance fills in the amount."}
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
      )}
    </>
  );
};

/*
 * EPP > Accounts > Voucher > Netting Off JV - Ac (old journal_knowking_ac.php): nets off one
 * party's balances between accounts. Save the date, remark and party (and a document), add the
 * account lines (picking an account fills in the party's balance on it), then Send for
 * Authorization once they balance. Authorizing and posting are done in the old EPP; opened from
 * its task, the voucher shows read-only.
 */
const EppNettingJvAc = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <NettingAcBody key={version} entry={entry} task={task} />;
};

export default EppNettingJvAc;
