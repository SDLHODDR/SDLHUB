import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getPayCancel, getPayCancelPayment, savePayCancel, savePayCancelLines, sendPayCancel } from "../../../services/eppPaymentService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker, VoucherMeta } from "../voucher/VoucherHeader";
import VoucherTable from "../voucher/VoucherTable";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { isoText, useEppContextVersion } from "../setup/setupUtils";
import { money } from "../opbal/opBalUtils";
import { useRemote } from "../voucher/voucherUtils";
import { STATUS_BADGE, num } from "./paymentUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Payment Dishonor / Cancel";

/** The facts of the payment reversed (read-only, from the payment). */
const PaymentFacts = ({ payment, total, lines }) => {
  if (!payment) return null;
  const left = lines ? lines.filter((l) => !l.doneIn).length : null;
  const facts = [
    ["Payment Date", isoText(payment.date)],
    ["Party", payment.party || "-"],
    ["Payment Mode", payment.payModeName || "-"],
    ["Bank", payment.bankName || "-"],
    ["Reference No", payment.refNo || "-"],
    ["Payment Remarks", payment.remarks || "-"],
    ["Bank Charges", money(payment.bankCharges)],
    ["Rounding Amount", money(payment.rounding)],
    ["Total Amount", money(total)],
  ];
  return (
    <>
      <div className="epp-mv-facts mt-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <span className="text-muted">{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {lines && (
        <div className="form-text">
          {lines.length} bill{lines.length === 1 ? "" : "s"}
          {left < lines.length ? `, ${lines.length - left} already dishonored / cancelled` : ""}. The bills to reverse are ticked after saving.
        </div>
      )}
    </>
  );
};

/** The header: date, the payment (new only), type and remarks. `cancel` null = a new one. */
const HeaderForm = ({ page, cancel, readOnly, onSaved, onNew }) => {
  const ctx = page.context;
  const c = cancel;
  const [f, bindForm] = useCoaForm(
    c ? { date: c.date, paymentNo: c.paymentNo, revTran: c.revTran || "D", remarks: c.remarks } : { date: ctx.today, paymentNo: "", revTran: "D", remarks: "" },
    (v) => {
      const e = requireFields(v, {
        date: "Please enter the date.",
        paymentNo: "Please select the payment.",
        revTran: "Please select Dishonor or Cancel.",
        remarks: "Please enter the remarks.",
      });
      if (!e.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)) e.date = `The date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`;
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const picked = useRemote(c ? "" : v.paymentNo, (id) => getPayCancelPayment(id), (d) => (d.payment ? d : null), "payment", TITLE);
  const payment = c ? c.payment : picked.data?.payment;
  const errors = { ...f.errors };
  if (!errors.date && payment && v.date && v.date < payment.date) errors.date = `The date can't be before the payment's (${isoText(payment.date)}).`;
  const paymentOptions = c ? [{ value: c.paymentNo, label: `${c.paymentNo} - ${c.party}` }] : page.payments;

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (errors.date && !f.errors.date) {
          f.setErrors((prev) => ({ ...prev, date: errors.date }));
          return;
        }
        f.save((values) => savePayCancel({ ...values, id: c?.id || "" }), onSaved);
      }}
    >
      <VendorGrid
        idPrefix="epp-pc"
        fields={[
          ["date", "Tran Date", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["paymentNo", "Payment No", "select", paymentOptions, true, "col-lg-6 col-md-8", { disabled: Boolean(c), loading: picked.loading }],
          ["revTran", "Type", "select", page.revTypes, true, "col-lg-3 col-md-4 col-sm-6"],
          ["remarks", "Remarks", "text", null, true, "col-lg-9 col-md-8"],
        ]}
        values={v}
        setField={f.setField}
        errors={errors}
        disabled={disabled}
        sizes={{ remarks: 60 }}
      />
      {c && <div className="form-text">The payment can't be changed once saved; clear it (Cancel) to reverse another one.</div>}
      <PaymentFacts payment={payment} total={c ? c.net : payment?.net} lines={c ? null : picked.data?.lines} />
      {(!readOnly || (c && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(c)} />}
          {c && onNew && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** The payment's bills, ticked to reverse (a party's together, as the old page). */
const LinesCard = ({ cancel, readOnly, busy, onSave, onSend }) => {
  const lines = cancel.lines || [];
  const [ticked, setTicked] = useState(() => new Set(lines.filter((l) => l.ticked).map((l) => l.id)));
  const saved = new Set(lines.filter((l) => l.ticked).map((l) => l.id));
  const changed = ticked.size !== saved.size || [...ticked].some((id) => !saved.has(id));
  const total = lines.filter((l) => ticked.has(l.id)).reduce((t, l) => t + num(l.pay), 0);
  const groups = new Set(lines.map((l) => l.group));
  // Rows carry their tick (new objects), so the table redraws its cells when it changes.
  const rows = lines.map((l) => ({ ...l, on: ticked.has(l.id) }));

  const toggle = (row, on) => {
    const next = new Set(ticked);
    // Ticking takes the party's bills not reversed yet; unticking clears all of them (also one already reversed elsewhere).
    lines.filter((l) => l.group === row.group && (!on || !l.doneIn)).forEach((l) => (on ? next.add(l.id) : next.delete(l.id)));
    setTicked(next);
  };

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    ...(readOnly
      ? []
      : [
          {
            header: "",
            style: { width: "48px" },
            className: "text-center",
            body: (r) => (
              <input
                id={`epp-pc-line-${r.id}`}
                type="checkbox"
                className="form-check-input"
                aria-label={`Reverse ${r.vouchNo}`}
                checked={r.on}
                disabled={busy || (Boolean(r.doneIn) && !r.on)}
                onChange={(event) => toggle(r, event.target.checked)}
              />
            ),
          },
        ]),
    { field: "vouchNo", header: "Voucher No", body: (r) => r.vouchNo },
    { field: "tranSer", header: "Trans Series", body: (r) => r.tranSer },
    { field: "date", header: "Date", className: "text-nowrap", body: (r) => r.date },
    {
      field: "party",
      header: "Description",
      body: (r) => (
        <>
          <div>{r.party || "-"}</div>
          {r.doneIn && <div className={`small ${r.on ? "text-danger" : "text-muted"}`}>Already reversed by {r.doneIn}</div>}
        </>
      ),
    },
    { header: "Net Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.net) },
    { header: "Payment Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.pay) },
  ];

  return (
    <div className="card">
      <div className="card-body">
        <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
          <h5 className="mb-0">Payment Details ({readOnly ? lines.length : `${ticked.size} of ${lines.length} ticked`})</h5>
        </div>
        {!readOnly && groups.size > 1 && (
          <div className="form-text mb-2">This payment has several parties: a party's bills are ticked together.</div>
        )}
        {cancel.twice?.length > 0 && (
          <div className="alert alert-danger py-2" role="alert">
            Already reversed by another dishonor / cancel of this payment: {cancel.twice.join(", ")}. Please untick and save before sending.
          </div>
        )}
        <SDLDataTable
          data={rows}
          columns={columns}
          dataKey="id"
          rows={50}
          tableStyle={{ minWidth: "820px" }}
          emptyMessage={readOnly ? "No bills." : "This payment has no bills."}
        />
        <div className="epp-jv-totals">
          <div>
            <span className="text-muted">Total</span>
            <strong>{money(readOnly ? cancel.net : total)}</strong>
          </div>
        </div>
        {!readOnly && (
          <div className="d-flex flex-column align-items-center gap-1 mt-3">
            <div className="d-flex flex-wrap gap-2 justify-content-center">
              <button type="button" className="btn btn-primary" onClick={() => onSave([...ticked])} disabled={busy || !changed}>
                <i className="ti ti-device-floppy me-1" />
                Save Details
              </button>
              {cancel.status !== "T" && (
                <button type="button" className="btn btn-warning" onClick={onSend} disabled={busy || changed || !cancel.canSend}>
                  {busy ? "Processing..." : "Send for Authorization"}
                </button>
              )}
            </div>
            {changed && <div className="form-text">Save the details to send it.</div>}
            {!changed && !cancel.canSend && cancel.status !== "T" && !cancel.twice?.length && (
              <div className="form-text">Tick and save the bills to reverse to send it.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const DishonorBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getPayCancel's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getPayCancel(id), "Unable to load the payment dishonors / cancels.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((x) => x + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the payment dishonors / cancels." });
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
          <div className="card-body text-center text-muted py-5">Unable to load the payment dishonors / cancels. Please reload the page.</div>
        </div>
      </>
    );
  }

  const cancel = page.cancel || null;
  const readOnly = Boolean(task) || (cancel ? !cancel.editable : page.access !== "edit");

  const onSaved = (data) => {
    setPage(data);
    setFormKey((x) => x + 1);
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
    const kind = page.revTypes.find((t) => t.value === cancel.revTran)?.label || "Dishonor / cancel";
    const sure = await confirmAction("Send for authorization?", `${kind} ${cancel.id} of payment ${cancel.paymentNo} (${money(cancel.net)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (sure) act(() => sendPayCancel(cancel.id), "Unable to send it for authorization.");
  };

  return (
    <>
      <SetupHeader
        entry={task ? null : entry}
        title={TITLE}
        meta={<VoucherMeta voucher={cancel} context={page.context} badges={STATUS_BADGE} label="No" />}
        noteIcon={cancel && !cancel.editable && !cancel.confirmed ? "ti-alert-triangle" : undefined}
        note={
          task
            ? "Payment dishonors / cancels are authorized and posted in the old EPP for now. Please authorize this one there."
            : cancel?.confirmed
              ? `Authorized${cancel.confDate ? ` on ${cancel.confDate}` : ""}. It can't be changed any more.`
              : cancel?.status === "T" && !readOnly
                ? "Awaiting authorization. Changing it takes it back to New; send it again afterwards."
                : cancel && !cancel.editable
                  ? "This one is of another year or can't be changed; it shows read-only."
                  : !cancel && page.access === "edit"
                    ? "Authorized payments of the last 18 months without an open dishonor / cancel can be picked."
                    : null
        }
      >
        {!task && (
          <VoucherPicker value={cancel?.id} options={page.cancels} onPick={pickVoucher} loading={Boolean(loadingId)} disabled={busy} placeholder="Open a dishonor / cancel" />
        )}
        {!task && <EppViewToggle view={view} onToggle={() => setView(view === "table" ? "form" : "table")} disabled={busy} />}
      </SetupHeader>
      {view === "table" && !task ? (
        <VoucherTable kind="pc" onOpen={pickVoucher} canEdit={page.access === "edit"} context={TITLE} />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!cancel && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a dishonor / cancel to see it.</p>
          ) : (
            <HeaderForm key={`${cancel?.id || "new"}/${formKey}`} page={page} cancel={cancel} readOnly={readOnly} onSaved={onSaved} onNew={task ? null : () => load("")} />
          )}
        </div>
      </div>
      {cancel && (
        <LinesCard
          key={`lines/${cancel.id}/${formKey}`}
          cancel={cancel}
          readOnly={readOnly}
          busy={busy}
          onSave={(ids) => act(() => savePayCancelLines(cancel.id, ids), "Unable to save the bills.")}
          onSend={send}
        />
      )}
      </>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Payment > Payment Dishonor / Cancel (old payment_dishonor.php): reverses an
 * authorized payment voucher, in full or for some of its parties. Save the header (the payment,
 * type, remarks), tick and save the bills to reverse, then Send for Authorization. Authorizing
 * and posting are done in the old EPP; opened from its task ("payment_dishonor"), it shows read-only.
 */
const EppPaymentDishonor = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <DishonorBody key={version} entry={entry} task={task} />;
};

export default EppPaymentDishonor;
