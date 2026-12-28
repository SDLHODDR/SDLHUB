import { useEffect, useRef, useState } from "react";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction } from "../../../../../shared/services/alertService";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  createSfmAllowance,
  createSfmExpense,
  fetchSfmExpense,
  fetchSfmIncentive,
  getSfmExpense,
  getSfmIncentive,
  rejectSfmExpense,
  rejectSfmIncentive,
  resendSfmExpense,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { codeText, isoText, useEppContextVersion } from "../setup/setupUtils";
import { money } from "../opbal/opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

/* The two screens: their texts, calls and the list's key (month for expenses, date for incentives). */
const KINDS = {
  exp: {
    title: "SFM Expense Voucher",
    what: "expenses",
    key: "prd",
    load: getSfmExpense,
    fetch: fetchSfmExpense,
    reject: rejectSfmExpense,
    doneText: "Voucher No",
  },
  inc: {
    title: "SFM Incentive Voucher",
    what: "incentives",
    key: "date",
    load: getSfmIncentive,
    fetch: fetchSfmIncentive,
    reject: rejectSfmIncentive,
    doneText: "Done",
  },
};
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task. */
const SfmBody = ({ entry, task, kind }) => {
  const k = KINDS[kind];
  const [page, setPage] = useState(null); // the screen's data | { failed }
  const [list, setList] = useState(null); // { rows, sfm, ... } of the month / date + division picked
  const [listFor, setListFor] = useState("");
  const [loadingList, setLoadingList] = useState(false);
  const [ticked, setTicked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [sfmWarn, setSfmWarn] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    k.load()
      .then((res) => active && setPage(ok(res, `Unable to load the SFM ${k.what}.`)))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: k.title, fallback: `Unable to load the SFM ${k.what}.` });
        setPage({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [k]);

  const ctx = page?.context;
  const [f, bindForm] = useCoaForm(
    kind === "exp" ? { prd: "", div: "" } : { date: "", div: "" },
    (v) =>
      requireFields(v, {
        [k.key]: kind === "exp" ? "Please select the month." : "Please enter the date.",
        div: "Please select the division.",
      }),
    k.title,
  );
  // The voucher date (expenses) and the rows ticked, checked before Create / Reject.
  const [a, bindAction] = useCoaForm(
    { date: "" },
    () => (ticked.size ? {} : { rows: "Please tick the employees first." }),
    k.title,
  );
  const [running, setRunning] = useState("");

  const showList = (data) => {
    setList(data);
    setListFor(`${data[k.key]}/${data.div}`);
    setTicked(new Set());
    a.setErrors({});
  };

  const loadList = async (values) => {
    if (!values[k.key] || !values.div) return;
    const mine = ++seq.current;
    setLoadingList(true);
    try {
      const data = ok(await k.load(values[k.key], values.div), `Unable to load the SFM ${k.what}.`);
      if (mine === seq.current) showList(data);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: k.title, fallback: `Unable to load the SFM ${k.what}.` });
    } finally {
      if (mine === seq.current) setLoadingList(false);
    }
  };

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={k.title} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the SFM {k.what}. Please reload the page.</div>
        </div>
      </>
    );
  }

  const readOnly = Boolean(task) || page.access !== "edit";
  const sfm = list ? list.sfm : page.sfm;
  const v = f.values;
  const current = list && listFor === `${v[k.key]}/${v.div}`;
  const rows = (current ? list.rows : []).map((r) => ({ ...r, ticked: ticked.has(r.id) }));
  const ready = rows.filter((r) => r.ready);
  const total = rows.reduce((s, r) => s + num(r.amount), 0);
  const tickedTotal = rows.filter((r) => r.ticked).reduce((s, r) => s + num(r.amount), 0);
  const hasVouchers = kind === "exp" && rows.some((r) => r.vouchNo);
  const working = busy || f.saving || a.saving;

  const setFilter = (name, value) => {
    if (value === v[name]) return;
    f.setField(name, value);
    setSfmWarn("");
    loadList({ ...v, [name]: value });
  };
  const toggle = (id) => {
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    a.setErrors((prev) => ({ ...prev, rows: "" }));
  };
  const toggleAll = () => {
    setTicked(ticked.size === ready.length ? new Set() : new Set(ready.map((r) => r.id)));
    a.setErrors((prev) => ({ ...prev, rows: "" }));
  };

  const getData = () =>
    f.save(
      (values) => k.fetch(values[k.key], values.div),
      (data) => {
        setSfmWarn("");
        showList(data);
      },
    );

  const after = (data) => {
    setSfmWarn(data.sfmSent === false ? "The SFM system couldn't be told about this." : "");
    showList(data);
  };
  // Create Voucher / Allowance or Reject: the rows ticked (and the date), confirmed first.
  const run = (what) => {
    // The voucher date is needed to create vouchers only.
    const d = a.values.date;
    const dateError =
      kind !== "exp" || what !== "create"
        ? ""
        : !d
          ? "Please enter the voucher date."
          : d < ctx.yearStart || d > ctx.yearEnd
            ? `The voucher date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`
            : "";
    if (dateError) {
      a.setErrors({ date: dateError, ...(ticked.size ? {} : { rows: "Please tick the employees first." }) });
      setTimeout(() => focusFirstInvalid(document.querySelector(".epp-sfm-action")), 0);
      return;
    }
    setRunning(what);
    const ids = [...ticked];
    const n = ids.length;
    const many = `${n} employee${n === 1 ? "" : "s"} (${money(tickedTotal)})`;
    a.save(async (values) => {
      const ask =
        what === "reject"
          ? ["Reject these?", `The ${k.what} of ${many} will be removed and SFM told they were rejected.`, {}]
          : kind === "exp"
            ? ["Create the vouchers?", `An authorized voucher dated ${isoText(values.date)} will be made and posted for ${many}.`, { note: "They are authorized and posted at once, as in the old EPP." }]
            : ["Create the allowances?", `The incentive of ${many} will be added to their payroll as this month's allowance (ITDQ).`, {}];
      if (!(await confirmAction(...ask))) throw Object.assign(new Error("cancelled"), { cancelled: true });
      if (what === "reject") return k.reject(v[k.key], v.div, ids);
      if (kind === "exp") return createSfmExpense({ prd: v.prd, div: v.div, date: values.date, ids });
      return createSfmAllowance(v.date, v.div, ids);
    }, after);
  };

  const resend = async () => {
    if (working) return;
    setBusy(true);
    try {
      const data = ok(await resendSfmExpense(v.prd, v.div), "Unable to send the voucher numbers to SFM.");
      setSfmWarn("");
      showList(data);
    } catch (error) {
      handleError(error, { context: k.title, fallback: "Unable to send the voucher numbers to SFM." });
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    ...(readOnly
      ? []
      : [
          {
            header: () => (
              <input
                type="checkbox"
                className="form-check-input"
                aria-label="Tick all"
                checked={ready.length > 0 && ticked.size === ready.length}
                onChange={toggleAll}
                disabled={!ready.length || working}
              />
            ),
            style: { width: "48px" },
            className: "text-center",
            body: (r) =>
              r.ready ? (
                <input
                  type="checkbox"
                  className="form-check-input"
                  aria-label={`Tick ${r.name}`}
                  checked={r.ticked}
                  onChange={() => toggle(r.id)}
                  disabled={working}
                />
              ) : null,
          },
        ]),
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "name", header: "Employee Name" },
    ...(kind === "exp"
      ? [
          { header: "Account (Dr)", body: (r) => (r.acctDr ? codeText(r.acctDr, r.acctDrName) : <span className="text-danger">Not set</span>) },
          { header: "Account (Cr)", body: (r) => (r.acctCr ? codeText(r.acctCr, r.acctCrName) : <span className="text-danger">Not set</span>) },
        ]
      : []),
    { header: "Amount", alignHeader: "right", style: { width: "14%" }, className: "text-end text-nowrap", body: (r) => money(r.amount) },
    {
      header: k.doneText,
      style: { width: "16%" },
      body: (r) =>
        r.vouchNo ? (
          kind === "inc" && r.vouchNo === "ITDQ" ? "Allowance (ITDQ)" : r.vouchNo
        ) : kind === "inc" && r.hasAllowance ? (
          <span className="text-warning">Month&apos;s allowance already given</span>
        ) : null,
    },
  ];

  return (
    <>
      <SetupHeader
        entry={task ? null : entry}
        title={k.title}
        meta={
          <span className="text-muted small">
            {ctx.year} · Site {ctx.site}
          </span>
        }
        note={
          task
            ? "These vouchers are authorized in the old EPP for now. Please authorize them there."
            : !sfm && !readOnly
              ? `This server isn't linked to the SFM system, so Get Data${kind === "exp" ? ", Create Voucher" : ""} and Reject are off. The list shows what was fetched before.`
              : null
        }
        noteIcon={task ? undefined : "ti-alert-triangle"}
      />
      <div className="card">
        <div className="card-body">
          <form
            ref={bindForm}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              getData();
            }}
          >
            <div className="row g-3 align-items-end">
              <div className="col-lg-8">
                <VendorGrid
                  idPrefix={`epp-sf${kind[0]}`}
                  fields={[
                    kind === "exp" ? ["prd", "Month", "select", page.periods, true, "col-md-6"] : ["date", "Date", "date", null, true, "col-md-6"],
                    ["div", "Division", "select", page.divisions, true, "col-md-6", { loading: loadingList }],
                  ]}
                  values={v}
                  setField={setFilter}
                  errors={f.errors}
                  disabled={working}
                />
              </div>
              {!readOnly && (
                <div className="col-lg-4 d-flex gap-2">
                  <button type="submit" className="btn btn-primary" disabled={working || !sfm}>
                    <i className="ti ti-cloud-download me-1" />
                    {f.saving ? "Getting..." : "Get Data"}
                  </button>
                </div>
              )}
            </div>
            <div className="form-text mt-1">Get Data brings the {k.what} from SFM; picking the {kind === "exp" ? "month" : "date"} and division shows what was fetched before.</div>
          </form>
        </div>
      </div>

      {current && (
        <div className="card">
          <div className="card-body epp-sfm-action" ref={bindAction}>
            {sfmWarn && <div className="alert alert-warning py-2">{sfmWarn}</div>}
            <div className="d-flex flex-wrap gap-2 align-items-end justify-content-between mb-3">
              <h5 className="mb-0">
                Employees ({rows.length})
                {!readOnly && ready.length > 0 && <span className="text-muted fw-normal ms-2 small">{ticked.size} ticked</span>}
              </h5>
              {kind === "exp" && !readOnly && ready.length > 0 && (
                <div style={{ minWidth: "240px" }}>
                  <VendorGrid
                    idPrefix="epp-sfe-a"
                    fields={[["date", "Voucher Date", "date", null, true, "col-12"]]}
                    values={a.values}
                    setField={a.setField}
                    errors={a.errors}
                    disabled={working}
                  />
                </div>
              )}
            </div>
            <SDLDataTable
              data={rows}
              columns={columns}
              dataKey="id"
              rows={50}
              tableStyle={{ minWidth: kind === "exp" ? "900px" : "600px" }}
              emptyMessage={`No ${k.what} for this ${kind === "exp" ? "month" : "date"} and division. Use Get Data to bring them from SFM.`}
            />
            {a.errors.rows && <div className="invalid-feedback d-block">{a.errors.rows}</div>}
            <div className="epp-jv-totals">
              <div>
                <span className="text-muted">Total {kind === "exp" ? "Expense" : "Incentive"} Amount</span>
                <strong>{money(total)}</strong>
              </div>
              {!readOnly && ready.length > 0 && (
                <div>
                  <span className="text-muted">Ticked</span>
                  <strong>{money(tickedTotal)}</strong>
                </div>
              )}
            </div>
            {!readOnly && (ready.length > 0 || hasVouchers) && (
              <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
                {ready.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-success"
                      onClick={() => run("create")}
                      disabled={working || (kind === "exp" && !sfm)}
                    >
                      {a.saving && running === "create" ? "Processing..." : kind === "exp" ? "Create Voucher" : "Create Allowance"}
                    </button>
                    <button type="button" className="btn btn-danger" onClick={() => run("reject")} disabled={working || !sfm}>
                      {a.saving && running === "reject" ? "Processing..." : kind === "exp" ? "Reject Voucher" : "Reject"}
                    </button>
                  </>
                )}
                {hasVouchers && (
                  <button type="button" className="btn btn-outline-secondary" onClick={resend} disabled={working || !sfm}>
                    <i className="ti ti-send me-1" />
                    Send to SFM again
                  </button>
                )}
              </div>
            )}
            {!readOnly && ready.length > 0 && (
              <div className="form-text text-center mt-1">
                {kind === "exp"
                  ? "Create Voucher makes an authorized, posted voucher for each employee ticked and sends the numbers to SFM."
                  : "Create Allowance adds each ticked employee's incentive to the month's payroll (allowance ITDQ)."}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Voucher > SFM Expense Voucher (old sfm_exp_voucher.php): pick the month and
 * division, Get Data from SFM, tick the employees, then Create Voucher (authorized and posted at
 * once, as the old page) or Reject.
 */
const EppSfmVoucher = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <SfmBody key={version} entry={entry} task={task} kind="exp" />;
};

/*
 * EPP > Accounts > Voucher > SFM Incentive Voucher (old sfm_incentive_voucher.php): pick the date
 * and division, Get Data from SFM, tick the employees, then Create Allowance (the month's payroll
 * allowance ITDQ) or Reject.
 */
export const EppSfmIncentive = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <SfmBody key={version} entry={entry} task={task} kind="inc" />;
};

export default EppSfmVoucher;
