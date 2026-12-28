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
  deleteSalaryPaymentEmployee,
  getSalaryPayment,
  getSalaryPaymentBank,
  getSalaryPaymentEmployees,
  getSalaryPaymentItems,
  openSalaryPaymentPrint,
  saveSalaryPayment,
  saveSalaryPaymentItems,
  sendSalaryPayment,
} from "../../../services/eppPaymentService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker, VoucherMeta } from "../voucher/VoucherHeader";
import { isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import { useRemote } from "../voucher/voucherUtils";
import { STATUS_BADGE, num } from "./paymentUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Salary Payment";

/** The payment's header: our bank, mode, charges, reference, remarks. `payment` null = a new payment. */
const HeaderForm = ({ page, payment, readOnly, onSaved, onNew, onPrint }) => {
  const ctx = page.context;
  const p = payment;
  const [f, bindForm] = useCoaForm(
    p
      ? {
          date: p.date, bank: p.bank, payMode: p.payMode, bankCharges: amountInput(p.bankCharges), chqName: p.chqName, refNo: p.refNo,
          anal: p.anal, remarks: p.remarks,
        }
      : { date: ctx.today, bank: "", payMode: "", bankCharges: "", chqName: "", refNo: "", anal: "", remarks: "" },
    (v) => {
      const e = {
        ...requireFields(v, {
          date: "Please enter the payment date.",
          bank: "Please select the bank.",
          payMode: "Please select the payment mode.",
          refNo: "Please enter the reference no.",
          remarks: "Please enter the remarks.",
        }),
        ...amountErrors(v, { bankCharges: "bank charges" }),
      };
      if (v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)) {
        e.date = `The payment date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`;
      }
      if (!e.bankCharges && num(v.bankCharges) && bank.ready && !bank.data?.bc) {
        e.bankCharges = "This bank has no bank charges account. Please set it in the Bank master first.";
      }
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const bank = useRemote(v.bank, (b) => getSalaryPaymentBank(b), (d) => d.bank || null, "bank's accounts", TITLE);
  const acs =
    v.bank === p?.bank && !bank.ready
      ? { balName: p.bankBal, balCctrName: p.bankBalCctr, bcName: p.bankBc, bcCctrName: p.bankBcCctr }
      : bank.data || {};
  const net = num(p?.paid) - num(p?.recovered) + num(v.bankCharges) + num(p?.rndAmt);
  const fact = (label, value) => (
    <div>
      <span className="text-muted">{label}</span>
      <strong>{value}</strong>
    </div>
  );

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => saveSalaryPayment({ ...values, id: p?.id || "" }), onSaved);
      }}
    >
      <VendorGrid
        idPrefix="epp-sp"
        fields={[
          ["date", "Date", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["bank", "Bank", "select", pickable(page.banks, p?.bank), true, "col-lg-3 col-md-4 col-sm-6"],
          ["payMode", "Payment Mode", "select", pickable(page.payModes, p?.payMode), true, "col-lg-3 col-md-4 col-sm-6"],
          ["bankCharges", "Bank Charges", "number", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["chqName", "Cheque Name", "plain", null, false, "col-lg-3 col-md-4 col-sm-6"],
          ["refNo", "Reference No", "text", null, true, "col-lg-3 col-md-4 col-sm-6"],
          ["anal", "A/c Analysis", "select", pickable(page.analyses, p?.anal), false, "col-lg-6 col-md-4"],
          ["remarks", "Remarks", "text", null, true, "col-lg-9"],
        ]}
        values={v}
        setField={f.setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ chqName: 140, refNo: 20, bankCharges: 15, remarks: 60 }}
      />
      <div className="epp-mv-facts mt-3">
        {fact("A/c Balance", v.bank ? acs.balName || "None set for this bank" : "-")}
        {fact("Cost Center Balance", v.bank ? acs.balCctrName || "-" : "-")}
        {fact("A/c Bank Charges", v.bank ? acs.bcName || "None set for this bank" : "-")}
        {fact("Cost Center Bank Charges", v.bank ? acs.bcCctrName || "-" : "-")}
        {p && fact("Total Amount", money(net))}
      </div>
      {(!readOnly || onPrint || (p && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(p)} />}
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

/** Who to add: employees with open bills (all, or of a payroll group), then Pick Bills. */
const EmployeePicker = ({ page, payment, disabled, onPick }) => {
  const [group, setGroup] = useState("");
  const [emps, setEmps] = useState([]);
  const [error, setError] = useState("");
  const key = `${payment.id}|${group}|${(payment.lines || []).length}`;
  const list = useRemote(
    key,
    (k) => getSalaryPaymentEmployees(...k.split("|").slice(0, 2)),
    (d) => d.employees || [],
    "employees",
    TITLE,
  );
  const setField = (name, value) => {
    setError("");
    if (name === "group") {
      setGroup(value);
      setEmps([]);
    } else setEmps(value);
  };
  const pick = () => {
    if (!emps.length && !group) {
      setError("Please pick the employees, or a payroll group.");
      return;
    }
    onPick(emps, emps.length ? "" : group);
  };
  return (
    <div className="mb-3">
      <VendorGrid
        idPrefix="epp-spe"
        fields={[
          ["group", "Payroll Group", "select", page.groups, false, "col-lg-4 col-md-5"],
          ["emps", "Employees", "multi", list.data, false, "col-lg-8 col-md-7", { loading: list.loading }],
        ]}
        values={{ group, emps }}
        setField={setField}
        errors={{ emps: error }}
        disabled={disabled}
      />
      <div className="d-flex flex-wrap gap-2 align-items-center mt-2">
        <button type="button" className="btn btn-primary" onClick={pick} disabled={disabled || list.loading}>
          <i className="ti ti-list-check me-1" />
          Pick Bills
        </button>
        <span className="form-text m-0">
          {group && !emps.length
            ? `No employee picked: all ${list.data.length} employees of the group with open bills are shown.`
            : `${list.data.length} employee${list.data.length === 1 ? "" : "s"} with open bills${group ? " in this group" : ""}, not yet on this payment.`}
        </span>
      </div>
    </div>
  );
};

/** The bills popup (old payment_salary_details.php): each employee's open bills, with the amount paid now. */
const BillsForm = ({ payment, employees, onClose, onSaved }) => {
  const items = employees.flatMap((e) => e.items.map((it) => ({ ...it, emp: e.emp, name: e.name })));
  const name = (it) => `amt_${it.id}`;
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(items.map((it) => [name(it), amountInput(it.amount)])),
    (v) => {
      const e = {};
      const net = {};
      items.forEach((it) => {
        const field = name(it);
        const bad = amountErrors(v, { [field]: "amount" }, { negative: [field] })[field];
        const amt = num(v[field]);
        if (bad) e[field] = bad;
        else if (amt && amt < 0 !== num(it.left) < 0) {
          e[field] = num(it.left) < 0 ? "This bill's balance is negative: please enter a negative amount." : "The amount can't be negative.";
        } else if (Math.abs(amt) > Math.abs(num(it.left)) + 0.0001) {
          e[field] = num(it.left)
            ? `At most ${money(it.left)} is left on ${it.bill}.`
            : `${it.bill} is already settled in full elsewhere. Please clear its amount to take it off this payment.`;
        }
        net[it.emp] = (net[it.emp] || 0) + (it.recovered ? -amt : amt);
      });
      if (!Object.keys(e).length) {
        employees.forEach((emp) => {
          if ((net[emp.emp] || 0) < -0.0001) {
            e[`emp_${emp.emp}`] = `${emp.name}: the recoveries picked are ${money(-net[emp.emp])} more than the pay. An employee's payment can't be negative.`;
          }
        });
      }
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const of = (emp) => items.filter((it) => it.emp === emp);
  const sum = (list, recovered) => list.filter((it) => it.recovered === recovered).reduce((s, it) => s + num(v[name(it)]), 0);
  const paid = sum(items, false);
  const rec = sum(items, true);
  const full = (it) => num(it.left) !== 0 && num(v[name(it)]) === num(it.left);
  const setAmount = (it, value) => {
    f.setField(name(it), value);
    f.setErrors((prev) => ({ ...prev, [`emp_${it.emp}`]: "" }));
  };
  // The table redraws its cells only when its rows change: the amounts typed and their errors go in them.
  const rows = items.map((it) => ({ ...it, typed: v[name(it)] ?? "", error: f.errors[name(it)] || "" }));

  const groupHeader = (row) => {
    const list = of(row.emp);
    const open = list.filter((it) => num(it.left) !== 0);
    const all = open.length > 0 && open.every(full);
    const p = sum(list, false);
    const r = sum(list, true);
    const err = f.errors[`emp_${row.emp}`];
    return (
      <div>
        <div className="d-flex flex-wrap gap-3 align-items-center">
          <input
            type="checkbox"
            className="form-check-input m-0"
            aria-label={`Pay all of ${row.name}'s bills`}
            checked={all}
            disabled={f.saving || !open.length}
            onChange={(event) => open.forEach((it) => setAmount(it, event.target.checked ? amountInput(it.left) : ""))}
          />
          <strong>{row.name}</strong>
          <span className="text-muted small ms-auto">
            Pay {money(p)} · Recovered {money(r)} · Net <strong className={p - r < 0 ? "text-danger" : ""}>{money(p - r)}</strong>
          </span>
        </div>
        {err && <div className="text-danger small mt-1">{err}</div>}
      </div>
    );
  };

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
          disabled={f.saving || num(it.left) === 0}
          onChange={(event) => setAmount(it, event.target.checked ? amountInput(it.left) : "")}
        />
      ),
    },
    {
      field: "bill",
      header: "Bill No",
      body: (it) => (
        <>
          <div>{it.bill || "-"}</div>
          <div className="text-muted small">{it.ser}</div>
        </>
      ),
    },
    { field: "date", header: "Bill Date", style: { width: "110px" } },
    {
      header: "Pay / Recover",
      style: { width: "110px" },
      body: (it) => <span className={it.recovered ? "text-danger" : "text-success"}>{it.recovered ? "Recover" : "Pay"}</span>,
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
            id={`epp-spi-${it.id}`}
            aria-label={`Amount of ${it.bill}`}
            inputMode="decimal"
            maxLength={16}
            className={`form-control form-control-sm text-end${it.error ? " is-invalid" : ""}`}
            value={it.typed}
            onChange={(event) => setAmount(it, event.target.value)}
            disabled={f.saving}
          />
          {it.error && <div className="invalid-feedback d-block">{it.error}</div>}
        </>
      ),
    },
  ];

  return (
    <EppModal
      title="Employees' Bills"
      subtitle={`${TITLE} ${payment.id} · ${employees.length} employee${employees.length === 1 ? "" : "s"}`}
      size="xl"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() =>
        f.save(
          (values) =>
            saveSalaryPaymentItems(
              payment.id,
              employees.map((e) => e.emp),
              items.map((it) => ({ id: it.id, amount: values[name(it)] || "" })),
            ),
          onSaved,
        )
      }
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
          rows={100}
          rowsPerPageOptions={[100, 250, 500]}
          tableStyle={{ minWidth: "860px" }}
          rowGroupMode="subheader"
          groupRowsBy="emp"
          rowGroupHeaderTemplate={groupHeader}
          emptyMessage="These employees have no open bills at this site."
        />
        <div className="epp-jv-totals">
          <div>
            <span className="text-muted">Total Pay</span>
            <strong>{money(paid)}</strong>
          </div>
          <div>
            <span className="text-muted">Total Recovered</span>
            <strong>{money(rec)}</strong>
          </div>
          <div>
            <span className="text-muted">Net</span>
            <strong>{money(paid - rec)}</strong>
          </div>
        </div>
        <div className="form-text">
          Tick a bill to pay (or recover) what is left on it, or type a part of it. An empty amount leaves it off the payment; an employee
          with no bill left on is taken off the payment.
        </div>
      </div>
    </EppModal>
  );
};

/** Loads the employees' bills, then shows them. pick = { emps, group }. */
const BillsModal = ({ payment, pick, onClose, onSaved }) => {
  const [employees, setEmployees] = useState(null);
  useEffect(() => {
    let active = true;
    getSalaryPaymentItems(payment.id, pick.emps, pick.group)
      .then((res) => active && setEmployees(ok(res, "Unable to load the bills.").employees || []))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the bills." });
        onClose();
      });
    return () => {
      active = false;
    };
  }, [payment.id]); // eslint-disable-line react-hooks/exhaustive-deps -- pick and onClose are fixed per popup
  if (!employees) {
    return (
      <EppModal title="Employees' Bills" subtitle={`${TITLE} ${payment.id}`} size="xl" onClose={onClose}>
        <div className="text-center text-muted py-4">Loading the bills...</div>
      </EppModal>
    );
  }
  return <BillsForm payment={payment} employees={employees} onClose={onClose} onSaved={onSaved} />;
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const SalaryBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getSalaryPayment's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [pick, setPick] = useState(null); // the bills popup: { emps, group }
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getSalaryPayment(id), "Unable to load the salary payments.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((n) => n + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the salary payments." });
      setPage((prev) => prev || { failed: true });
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
        <SetupHeader entry={entry} title={TITLE} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the salary payments. Please reload the page.</div>
        </div>
      </>
    );
  }

  const payment = page.payment || null;
  const readOnly = Boolean(task) || (payment ? !payment.editable : page.access !== "edit");
  const lines = payment?.lines || [];
  const byEmp = {};
  lines.forEach((l) => {
    const e = (byEmp[l.emp] ||= { emp: l.emp, name: l.name, paid: 0, recovered: 0, bills: 0 });
    e.bills += 1;
    if (l.recovered) e.recovered += num(l.amount);
    else e.paid += num(l.amount);
  });

  const onSaved = (data) => {
    setPage(data);
    setFormKey((n) => n + 1);
    setPick(null);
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
    const sure = await confirmAction(
      "Send for authorization?",
      `${TITLE} ${payment.id} (${payment.employees} employee${payment.employees === 1 ? "" : "s"}, ${money(payment.net)}) will be sent for authorization.`,
      { note: "It is authorized and posted in the old EPP." },
    );
    if (sure) act(() => sendSalaryPayment(payment.id), "Unable to send the salary payment for authorization.");
  };

  const removeEmp = async (e) => {
    const sure = await confirmAction("Remove this employee?", `${e.name}: ${e.bills} bill${e.bills === 1 ? "" : "s"}, net ${money(e.paid - e.recovered)}.`);
    if (sure) act(() => deleteSalaryPaymentEmployee(payment.id, e.emp), "Unable to remove the employee.");
  };

  const print = () => openSalaryPaymentPrint(payment.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to make the print." }));

  const groupHeader = (row) => {
    const e = byEmp[row.emp];
    return (
      <div className="d-flex flex-wrap gap-3 align-items-center">
        <strong>{e.name}</strong>
        <span className="text-muted small ms-auto">
          Pay {money(e.paid)} · Recovered {money(e.recovered)} · Net <strong>{money(e.paid - e.recovered)}</strong>
        </span>
        {!readOnly && (
          <SDLActionButtons
            row={e}
            actions={[
              { key: "edit", label: `Change ${e.name}'s bills`, onClick: () => setPick({ emps: [e.emp], group: "" }) },
              { key: "delete", label: `Remove ${e.name} from the payment`, onClick: removeEmp },
            ]}
          />
        )}
      </div>
    );
  };

  const columns = [
    {
      field: "bill",
      header: "Bill No",
      body: (r) => (
        <>
          <div>{r.bill || "-"}</div>
          <div className="text-muted small">{r.ser}</div>
        </>
      ),
    },
    { field: "date", header: "Bill Date", style: { width: "120px" } },
    { header: "Bill Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.tot) },
    { header: "Pay", alignHeader: "right", className: "text-end text-nowrap", body: (r) => (r.recovered ? "" : money(r.amount)) },
    { header: "Recovered", alignHeader: "right", className: "text-end text-nowrap", body: (r) => (r.recovered ? money(r.amount) : "") },
  ];

  return (
    <>
      <SetupHeader
        entry={task ? null : entry}
        title={TITLE}
        meta={<VoucherMeta voucher={payment} context={page.context} badges={STATUS_BADGE} label="Payment" />}
        noteIcon={payment && !payment.editable && !payment.confirmed ? "ti-alert-triangle" : undefined}
        note={
          task
            ? "Salary payments are authorized and posted in the old EPP for now. Please authorize this one there."
            : payment?.confirmed
              ? `Authorized${payment.confDate ? ` on ${payment.confDate}` : ""}. It can't be changed any more. The Maha Pay file is made on Mahapay Upload; the cheque, letters and Excel are in the old EPP.`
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
            onPick={load}
            loading={Boolean(loadingId)}
            disabled={busy}
            placeholder="Open a salary payment"
          />
        )}
      </SetupHeader>
      <div className="card">
        <div className="card-body">
          {!payment && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a salary payment to see it.</p>
          ) : (
            <HeaderForm
              key={`${payment?.id || "new"}/${formKey}`}
              page={page}
              payment={payment}
              readOnly={readOnly}
              onSaved={onSaved}
              onNew={task ? null : () => load("")}
              onPrint={payment?.confirmed ? print : null}
            />
          )}
        </div>
      </div>

      {payment && (
        <div className="card">
          <div className="card-body">
            <h5 className="mb-3">
              Payment Details ({Object.keys(byEmp).length} employee{Object.keys(byEmp).length === 1 ? "" : "s"}, {lines.length} bill
              {lines.length === 1 ? "" : "s"})
            </h5>
            {!readOnly && (
              <EmployeePicker
                key={formKey}
                page={page}
                payment={payment}
                disabled={busy}
                onPick={(emps, group) => setPick({ emps, group })}
              />
            )}
            <SDLDataTable
              data={lines}
              columns={columns}
              dataKey="id"
              rows={50}
              tableStyle={{ minWidth: "760px" }}
              rowGroupMode="subheader"
              groupRowsBy="emp"
              rowGroupHeaderTemplate={groupHeader}
              emptyMessage={readOnly ? "No details." : "No employees yet. Pick employees (or a payroll group) and their bills."}
            />
            <div className="epp-jv-totals">
              <div>
                <span className="text-muted">Total Pay</span>
                <strong>{money(payment.paid)}</strong>
              </div>
              <div>
                <span className="text-muted">Total Recovered</span>
                <strong>{money(payment.recovered)}</strong>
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
                {!payment.canSend && <div className="form-text">Add the employees&apos; bills (with a total amount above zero) to send it.</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {pick && payment && <BillsModal payment={payment} pick={pick} onClose={() => setPick(null)} onSaved={onSaved} />}
    </>
  );
};

/*
 * EPP > Accounts > Payment > Salary Payment (old payment_salary.php): one payment from a bank of
 * the site to many employees, of their open bills (salary, reimbursements, ...) less what is
 * recovered (advances). Save the header, pick employees (or a payroll group) and their bills,
 * then Send for Authorization. Authorizing and posting are done in the old EPP; opened from its
 * task ("sal_pay"), the payment shows read-only.
 */
const EppSalaryPayment = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <SalaryBody key={version} entry={entry} task={task} />;
};

export default EppSalaryPayment;
