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
  deletePaymentItem,
  getPayment,
  getPaymentBank,
  getPaymentHistory,
  getPaymentItems,
  getPaymentParties,
  getPaymentParty,
  openPaymentPrint,
  savePayment,
  savePaymentItems,
  savePaymentRef,
  sendPayment,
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

const TITLE = "Payment Voucher";
const BANK_FIELDS = partyBankFields(25);

/** The payment's header: party and its bank, mode, our bank, charges, rounding. `payment` null = a new payment. */
const HeaderForm = ({ page, payment, readOnly, onSaved, onNew, onPrint, onChangeRef }) => {
  const ctx = page.context;
  const p = payment;
  const [f, bindForm] = useCoaForm(
    p
      ? {
          date: p.date, type: p.type, code: p.code, sundryBank: p.sundryBank, sundryBranch: p.sundryBranch, sundryIfsc: p.sundryIfsc,
          sundryAcno: p.sundryAcno, payMode: p.payMode, chqName: p.chqName, refNo: p.refNo, bank: p.bank, tranType: p.tranType,
          bankCharges: amountInput(p.bankCharges), anal: p.anal, rndAcct: p.rndAcct, rndAmt: amountInput(p.rndAmt), remarks: p.remarks,
        }
      : {
          date: ctx.today, type: "", code: "", sundryBank: "", sundryBranch: "", sundryIfsc: "", sundryAcno: "", payMode: "", chqName: "",
          refNo: "", bank: "", tranType: "", bankCharges: "", anal: "", rndAcct: page.rndDefault || "", rndAmt: "", remarks: "",
        },
    (v) => {
      const e = {
        ...requireFields(v, {
          date: "Please enter the payment date.",
          type: "Please select the sundry type.",
          code: "Please select the sundry name.",
          payMode: "Please select the payment mode.",
          refNo: "Please enter the reference no.",
          bank: "Please select the bank.",
          tranType: "Please select the transaction type.",
        }),
        ...amountErrors(v, { bankCharges: "bank charges", rndAmt: "rounding amount" }, { negative: ["rndAmt"] }),
      };
      if (v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)) {
        e.date = `The payment date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`;
      }
      if (!e.rndAmt && num(v.rndAmt) && !v.rndAcct) e.rndAcct = "Please select the rounding account: there is a rounding amount.";
      if (!e.bankCharges && num(v.bankCharges) && bank.ready && !bank.data?.bc) {
        e.bankCharges = "This bank has no bank charges account. Please set it in the Bank master first.";
      }
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const ownType = p && v.type === p.type;

  const parties = useRemote(v.type, (t) => getPaymentParties(t), (d) => d.parties || [], "parties", TITLE);
  const partyKey = v.type && v.code ? `${v.type}|${v.code}` : "";
  const party = useRemote(partyKey, (key) => getPaymentParty(...key.split("|")), (d) => d.info || null, "party's details", TITLE);
  const bank = useRemote(v.bank, (b) => getPaymentBank(b), (d) => d.bank || null, "bank's accounts", TITLE);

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
  const partyChanged = p && (v.type !== p.type || v.code !== p.code) && (p.lines || []).length > 0;
  const bc = v.bank === p?.bank && !bank.ready ? { bcName: p.bankBc, bcCctrName: p.bankBcCctr } : bank.data || {};
  const net = num(p?.credit) - num(p?.debit) + num(v.bankCharges) + num(v.rndAmt);

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => savePayment({ ...values, id: p?.id || "" }), onSaved);
      }}
    >
      <VendorGrid
        idPrefix="epp-mp"
        fields={[
          ["date", "Date", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["type", "Sundry Type", "select", page.sundryTypes, true, "col-lg-3 col-md-4 col-sm-6"],
          ["code", "Sundry Name", "select", partyOptions, true, "col-lg-6 col-md-4", { loading: parties.loading, disabled: !v.type }],
          ...BANK_FIELDS.fields,
          ["payMode", "Payment Mode", "select", pickable(page.payModes, p?.payMode), true, "col-lg-3 col-md-4 col-sm-6"],
          ["chqName", "Cheque Name", "plain", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["refNo", "Reference No", "text", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["bank", "Bank", "select", pickable(page.banks, p?.bank), true, "col-lg-3 col-md-4 col-sm-6"],
          ["tranType", "Transaction Type", "select", page.tranTypes, true, "col-lg-3 col-md-4 col-sm-6"],
          ["bankCharges", "Bank Charges", "number", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["anal", "A/c Analysis", "select", pickable(page.analyses, p?.anal), false, "col-lg-6 col-md-4"],
          ["rndAcct", "Rounding A/c", "select", pickable(page.rndAccounts, p?.rndAcct), false, "col-lg-6 col-md-8"],
          ["rndAmt", "Rounding Amount", "number", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["remarks", "Remarks", "text", null, false, "col-lg-9"],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ ...BANK_FIELDS.sizes, chqName: 140, refNo: 20, bankCharges: 15, rndAmt: 15, remarks: 60 }}
      />
      <div className="epp-mv-facts mt-3">
        <div>
          <span className="text-muted">A/c Bank Charges</span>
          <strong>{v.bank ? bc.bcName || "None set for this bank" : "-"}</strong>
        </div>
        <div>
          <span className="text-muted">Cost Center Bank Charges</span>
          <strong>{v.bank ? bc.bcCctrName || "-" : "-"}</strong>
        </div>
        {p && (
          <div>
            <span className="text-muted">Total Amount</span>
            <strong>{money(net)}</strong>
          </div>
        )}
      </div>
      {partyChanged && !readOnly && <div className="form-text text-warning">Another party: saving clears the items picked on this payment.</div>}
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

/** The details popup: the party's open items, each with the amount paid now (old misc_payment_details.php). */
const ItemsForm = ({ payment, items, onClose, onSaved }) => {
  const name = (it) => `amt_${it.id}`;
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(items.map((it) => [name(it), amountInput(it.amount)])),
    (v) => {
      const e = {};
      let cr = 0;
      let dr = 0;
      items.forEach((it) => {
        const field = name(it);
        const bad = amountErrors(v, { [field]: "amount" }, { negative: [field] })[field];
        const amt = num(v[field]);
        if (bad) e[field] = bad;
        else if (amt && amt < 0 !== num(it.left) < 0) {
          e[field] = num(it.left) < 0 ? "This item's balance is negative: please enter a negative amount." : "The amount can't be negative.";
        } else if (Math.abs(amt) > Math.abs(num(it.left)) + 0.0001) {
          e[field] = num(it.left)
            ? `At most ${money(it.left)} is left on ${it.bill}.`
            : `${it.bill} is already settled in full elsewhere. Please clear its amount to take it off this payment.`;
        }
        if (it.debit) dr += amt;
        else cr += amt;
      });
      if (!Object.keys(e).length && cr - dr < -0.0001) {
        e.items = `The debits picked (${money(dr)}) are more than the credits (${money(cr)}): the payment can't be negative.`;
      }
      return e;
    },
    TITLE,
  );
  const sum = (debit) => items.filter((it) => it.debit === debit).reduce((s, it) => s + num(f.values[name(it)]), 0);
  const cr = sum(false);
  const dr = sum(true);
  // The table redraws its cells only when its rows change: the amounts typed and their errors go in them.
  const rows = items.map((it) => ({ ...it, typed: f.values[name(it)] ?? "", error: f.errors[name(it)] || "" }));
  const full = (it) => num(it.left) !== 0 && num(it.typed) === num(it.left);

  const columns = [
    {
      header: "",
      style: { width: "40px" },
      body: (it) => (
        <input
          type="checkbox"
          className="form-check-input"
          aria-label={`Pay ${it.bill} in full`}
          checked={full(it)}
          disabled={f.saving}
          onChange={(event) => {
            f.setField(name(it), event.target.checked ? amountInput(it.left) : "");
            f.setErrors((prev) => ({ ...prev, items: "" }));
          }}
        />
      ),
    },
    {
      field: "bill",
      header: "Bill No",
      body: (it) => (
        <>
          <div>{it.bill || "-"}</div>
          <div className="text-muted small">
            {it.ser}
            {it.refNo && it.refNo !== it.bill ? ` · ${it.refNo}` : ""}
          </div>
        </>
      ),
    },
    { field: "date", header: "Bill Date", style: { width: "110px" } },
    {
      header: "Cr / Dr",
      style: { width: "70px" },
      body: (it) => <span className={it.debit ? "text-danger" : "text-success"}>{it.debit ? "Dr" : "Cr"}</span>,
    },
    { header: "Total", alignHeader: "right", className: "text-end text-nowrap", body: (it) => money(it.tot) },
    { header: "Adjusted", alignHeader: "right", className: "text-end text-nowrap", body: (it) => money(it.adjusted) },
    { header: "Left", alignHeader: "right", className: "text-end text-nowrap", body: (it) => money(it.left) },
    {
      header: "Amount",
      alignHeader: "right",
      style: { width: "170px" },
      body: (it) => (
        <>
          <input
            id={`epp-mpi-${it.id}`}
            aria-label={`Amount of ${it.bill}`}
            inputMode="decimal"
            maxLength={16}
            className={`form-control form-control-sm text-end${it.error ? " is-invalid" : ""}`}
            value={it.typed}
            onChange={(event) => {
              f.setField(name(it), event.target.value);
              f.setErrors((prev) => ({ ...prev, items: "" }));
            }}
            disabled={f.saving}
          />
          {it.error && <div className="invalid-feedback d-block">{it.error}</div>}
        </>
      ),
    },
  ];

  return (
    <EppModal
      title="Payment Details"
      subtitle={`${TITLE} ${payment.id} · ${payment.party}`}
      size="xl"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() => f.save((v) => savePaymentItems(payment.id, items.map((it) => ({ id: it.id, amount: v[name(it)] || "" }))), onSaved)}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} disabled={!items.length} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <SDLDataTable
          data={rows}
          columns={columns}
          dataKey="id"
          rows={10}
          tableStyle={{ minWidth: "860px" }}
          emptyMessage="No open items of this party at this site."
        />
        <div className="epp-jv-totals">
          <div>
            <span className="text-muted">Total Cr</span>
            <strong>{money(cr)}</strong>
          </div>
          <div>
            <span className="text-muted">Total Dr</span>
            <strong>{money(dr)}</strong>
          </div>
          <div>
            <span className="text-muted">Payment Amount</span>
            <strong className={cr - dr < 0 ? "text-danger" : ""}>{money(cr - dr)}</strong>
          </div>
        </div>
        {f.errors.items && <div className="text-danger small text-end mt-1">{f.errors.items}</div>}
        <div className="form-text">Tick an item to pay what is left on it, or type a part of it. An empty amount leaves it off the payment.</div>
      </div>
    </EppModal>
  );
};

/** Loads the party's items, then shows them. */
const ItemsModal = ({ payment, onClose, onSaved }) => {
  const [items, setItems] = useState(null);
  useEffect(() => {
    let active = true;
    getPaymentItems(payment.id)
      .then((res) => active && setItems(ok(res, "Unable to load the party's items.").items || []))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the party's items." });
        onClose();
      });
    return () => {
      active = false;
    };
  }, [payment.id]); // eslint-disable-line react-hooks/exhaustive-deps -- onClose is fixed per popup
  if (!items) {
    return (
      <EppModal title="Payment Details" subtitle={`${TITLE} ${payment.id} · ${payment.party}`} size="xl" onClose={onClose}>
        <div className="text-center text-muted py-4">Loading the party&apos;s items...</div>
      </EppModal>
    );
  }
  return <ItemsForm payment={payment} items={items} onClose={onClose} onSaved={onSaved} />;
};

/** The party's last 5 payments before this one (old Payment History). */
const HistoryModal = ({ payment, onClose }) => {
  const history = useRemote(payment.id, (id) => getPaymentHistory(id), (d) => d.history || [], "payment history", TITLE);
  return (
    <EppModal title="Payment History" subtitle={payment.party} onClose={onClose}>
      {history.loading ? (
        <div className="text-center text-muted py-4">Loading...</div>
      ) : (
        <SDLDataTable
          data={history.data}
          columns={[
            { field: "date", header: "Date" },
            { field: "id", header: "Tran No" },
            { header: "Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.net) },
          ]}
          dataKey="id"
          rows={5}
          emptyMessage="No earlier payments."
        />
      )}
    </EppModal>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const PaymentBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getPayment's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [popup, setPopup] = useState(""); // "" | "items" | "history" | "ref"
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getPayment(id), "Unable to load the payments.");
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
    setPopup("");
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
    if (sure) act(() => sendPayment(payment.id), "Unable to send the payment for authorization.");
  };

  const removeLine = async (row) => {
    const sure = await confirmAction("Remove this item?", `${row.ser} ${row.refNo || row.vouchNo}: ${money(num(row.credit) || num(row.debit))}.`);
    if (sure) act(() => deletePaymentItem(payment.id, row.id), "Unable to remove the item.");
  };

  const print = () => openPaymentPrint(payment.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to make the print." }));

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "ser", header: "Tran Ref", style: { width: "90px" } },
    {
      field: "refNo",
      header: "Ref No",
      body: (r) => (
        <>
          <div>{r.refNo || r.vouchNo}</div>
          {r.refDate && <div className="text-muted small">{r.refDate}</div>}
        </>
      ),
    },
    {
      field: "billNo",
      header: "Bill No",
      body: (r) => (
        <>
          <div>{r.billNo || "-"}</div>
          {r.billDate && <div className="text-muted small">{r.billDate}</div>}
        </>
      ),
    },
    { header: "Bill Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.tot) },
    {
      field: "acct",
      header: "A/c",
      body: (r) => (
        <>
          <div>{codeText(r.acct, r.acctName)}</div>
          {r.party && <div className="text-muted small">{r.party}</div>}
        </>
      ),
    },
    { header: "Cr Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => (num(r.credit) ? money(r.credit) : "") },
    { header: "Dr Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => (num(r.debit) ? money(r.debit) : "") },
    ...(readOnly
      ? []
      : [
          {
            header: "",
            style: { width: "60px" },
            body: (r) => <SDLActionButtons row={r} actions={[{ key: "delete", label: "Remove this item", onClick: removeLine }]} />,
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
        <VoucherTable kind="mp" onOpen={pickVoucher} canEdit={page.access === "edit"} context={TITLE} />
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
              onChangeRef={!task && payment?.canChangeRef ? () => setPopup("ref") : null}
            />
          )}
        </div>
      </div>

      {payment && (
        <div className="card">
          <div className="card-body">
            <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
              <h5 className="mb-0">Payment Details ({lines.length})</h5>
              <div className="d-flex flex-wrap gap-2">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setPopup("history")} disabled={busy}>
                  <i className="ti ti-history me-1" />
                  Payment History
                </button>
                {!readOnly && (
                  <button type="button" className="btn btn-primary" onClick={() => setPopup("items")} disabled={busy}>
                    <i className="ti ti-plus me-1" />
                    Add Details
                  </button>
                )}
              </div>
            </div>
            <SDLDataTable
              data={lines}
              columns={columns}
              dataKey="id"
              rows={25}
              tableStyle={{ minWidth: "900px" }}
              emptyMessage={readOnly ? "No details." : "No details yet. Add the party's bills to pay."}
            />
            <div className="epp-jv-totals">
              <div>
                <span className="text-muted">Total Cr</span>
                <strong>{money(payment.credit)}</strong>
              </div>
              <div>
                <span className="text-muted">Total Dr</span>
                <strong>{money(payment.debit)}</strong>
              </div>
              <div>
                <span className="text-muted">Total Amount</span>
                <strong>{money(payment.net)}</strong>
              </div>
            </div>
            {!readOnly && payment.status !== "T" && (
              <div className="d-flex flex-column align-items-center gap-1 mt-3">
                <button type="button" className="btn btn-warning" onClick={send} disabled={busy || !payment.canSend}>
                  {busy ? "Processing..." : "Send for Authorization"}
                </button>
                {!payment.canSend && <div className="form-text">Add the details (with a total amount above zero) to send it.</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {popup === "items" && payment && <ItemsModal payment={payment} onClose={() => setPopup("")} onSaved={onSaved} />}
      {popup === "history" && payment && <HistoryModal payment={payment} onClose={() => setPopup("")} />}
      {popup === "ref" && payment && (
        <RefModal title={TITLE} payment={payment} onSave={savePaymentRef} onSaved={onSaved} onClose={() => setPopup("")} />
      )}
      </>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Payment > Payment Voucher (old misc_payment.php): a site's payments of the EPP
 * year from one of its banks to a party. Save the header, add the party's open items (Add
 * Details), then Send for Authorization. Authorizing and posting are done in the old EPP; opened
 * from its task ("misc_pay"), the payment shows read-only.
 */
const EppPaymentVoucher = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <PaymentBody key={version} entry={entry} task={task} />;
};

export default EppPaymentVoucher;
