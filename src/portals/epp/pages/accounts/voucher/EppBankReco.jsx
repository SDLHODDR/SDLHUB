import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import Badge from "../../../../../shared/components/Badge";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getBankReco, reverseBankReco, saveBankReco } from "../../../services/eppVoucherService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { isoText, todayIso, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Bank Reconciliation";
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;
const STATUS_BADGE = { N: ["Not reconciled", "bg-secondary"], R: ["Reconciled", "bg-success"], E: ["Closed", "bg-dark"] };

/** The entries of the filter applied, to tick and reconcile. */
const RecoList = ({ list, filter, busy, onDone }) => {
  const [picks, setPicks] = useState({}); // { [id]: { date, amount } }
  const [errors, setErrors] = useState({});
  const [fillDate, setFillDate] = useState("");
  // Read when a row is ticked: the table keeps its cells (and their handlers) until the rows change.
  const fillRef = useRef("");
  useEffect(() => {
    fillRef.current = fillDate;
  }, [fillDate]);
  const [onlyTicked, setOnlyTicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const boxRef = useRef(null);
  const today = todayIso();
  const rows = list.rows || [];
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const ticked = Object.keys(picks);
  const total = ticked.reduce((s, id) => s + num(byId[id]?.type === "R" ? byId[id]?.left : picks[id].amount), 0);

  const setPick = (id, next) => {
    setPicks((p) => ({ ...p, [id]: { ...p[id], ...next } }));
    setErrors((e) => ({ ...e, [`date_${id}`]: "", [`amt_${id}`]: "" }));
  };
  const tick = (r, on) => {
    setPicks((p) => {
      const n = { ...p };
      if (on) n[r.id] = { date: fillRef.current, amount: amountInput(r.left) };
      else delete n[r.id];
      return n;
    });
    setErrors((e) => ({ ...e, [`date_${r.id}`]: "", [`amt_${r.id}`]: "" }));
  };

  const validate = () => {
    const e = {};
    ticked.forEach((id) => {
      const r = byId[id];
      const p = picks[id];
      if (!p.date) e[`date_${id}`] = "Please enter the statement date.";
      else if (p.date > today) e[`date_${id}`] = "The statement date can't be after today.";
      if (r.type === "P") {
        const f = `amt_${id}`;
        const bad = amountErrors({ [f]: p.amount }, { [f]: "amount" }, { negative: [f] })[f];
        const amt = num(p.amount);
        if (bad) e[f] = bad;
        else if (!amt) e[f] = "Please enter the amount to reconcile.";
        else if (amt < 0 !== num(r.left) < 0) e[f] = num(r.left) < 0 ? "This entry is negative: please enter a negative amount." : "The amount can't be negative.";
        else if (Math.abs(amt) > Math.abs(num(r.left)) + 0.0001) e[f] = `At most ${money(r.left)} is left to reconcile.`;
      }
    });
    return e;
  };
  const showErrors = (e) => {
    setErrors(e);
    // The entries with errors may be on another page of the table: show the ticked ones only.
    setOnlyTicked(true);
    focusFirstInvalid(boxRef.current);
  };

  const save = async () => {
    if (saving || !ticked.length) return;
    const e = validate();
    if (Object.keys(e).length) return showErrors(e);
    setSaving(true);
    try {
      const res = await saveBankReco(
        filter,
        ticked.map((id) => ({ id, date: picks[id].date, amount: byId[id].type === "R" ? byId[id].left : picks[id].amount })),
      );
      const data = ok(res, "Unable to save the reconciliation.");
      notifySuccess(res.message || "Saved.");
      onDone(data);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) showErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to save the reconciliation." });
    } finally {
      setSaving(false);
    }
  };

  const reverse = async (r) => {
    const sure = await confirmAction(
      "Mark as not reconciled?",
      `${r.tranId} (${money(num(r.debit) || num(r.credit))}): its reconciliation of ${money(r.reconciled)} will be removed.`,
    );
    if (!sure) return;
    setSaving(true);
    try {
      const res = await reverseBankReco(filter, r.id);
      const data = ok(res, "Unable to reverse the reconciliation.");
      notifySuccess(res.message || "Done.");
      onDone(data);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to reverse the reconciliation." });
    } finally {
      setSaving(false);
    }
  };

  const lock = busy || saving;
  // The table redraws its cells only when its rows change: what is typed and the errors go in them.
  const shown = (onlyTicked ? rows.filter((r) => picks[r.id]) : rows).map((r) => ({
    ...r,
    pick: picks[r.id] || null,
    dateError: errors[`date_${r.id}`] || "",
    amtError: errors[`amt_${r.id}`] || "",
    lock,
  }));

  const columns = [
    {
      header: "",
      style: { width: "40px" },
      body: (r) => (
        <input
          type="checkbox"
          className="form-check-input"
          aria-label={`Reconcile ${r.tranId}`}
          checked={r.done || Boolean(r.pick)}
          disabled={r.done || r.lock}
          onChange={(event) => tick(r, event.target.checked)}
        />
      ),
    },
    { field: "date", header: "Date", className: "text-nowrap" },
    {
      header: "Statement Date",
      style: { width: "170px" },
      body: (r) =>
        r.pick ? (
          <>
            <SDLCalendar
              value={isoToDate(r.pick.date)}
              onChange={(d) => setPick(r.id, { date: d ? toISODate(d) : "" })}
              allowAllDates
              showHolidays={false}
              maxDate={new Date()}
              disabled={r.lock}
              inputClassName={r.dateError ? "is-invalid" : ""}
            />
            {r.dateError && <div className="invalid-feedback d-block">{r.dateError}</div>}
          </>
        ) : (
          <span className="text-muted">{r.statDate ? isoText(r.statDate) : ""}</span>
        ),
    },
    {
      field: "party",
      header: "Description",
      body: (r) => (
        <>
          <div>
            {r.tranId}
            {r.party ? ` - ${r.party}` : ""}
          </div>
          <Badge text={(STATUS_BADGE[r.status] || [r.status])[0]} className={`${(STATUS_BADGE[r.status] || [])[1] || "bg-secondary"} mt-1`} />
        </>
      ),
    },
    { field: "mode", header: "Payment Mode" },
    { field: "refNo", header: "Cheque No" },
    { header: "Debit", alignHeader: "right", className: "text-end text-nowrap", body: (r) => (num(r.debit) ? money(r.debit) : "") },
    { header: "Credit", alignHeader: "right", className: "text-end text-nowrap", body: (r) => (num(r.credit) ? money(r.credit) : "") },
    { header: "Reconciled", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.reconciled) },
    {
      header: "Reco",
      alignHeader: "right",
      style: { width: "150px" },
      body: (r) => {
        if (!r.pick || r.type === "R") return <div className="text-end">{r.done ? "" : money(r.left)}</div>;
        return (
          <>
            <input
              id={`epp-br-amt-${r.id}`}
              aria-label={`Amount to reconcile on ${r.tranId}`}
              inputMode="decimal"
              maxLength={16}
              className={`form-control form-control-sm text-end${r.amtError ? " is-invalid" : ""}`}
              value={r.pick.amount}
              onChange={(event) => setPick(r.id, { amount: event.target.value })}
              disabled={r.lock}
            />
            {r.amtError && <div className="invalid-feedback d-block">{r.amtError}</div>}
          </>
        );
      },
    },
    {
      header: "",
      style: { width: "50px" },
      body: (r) =>
        r.canReverse ? (
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            title="Mark as not reconciled"
            aria-label={`Mark ${r.tranId} as not reconciled`}
            disabled={r.lock}
            onClick={() => reverse(r)}
          >
            <i className="ti ti-arrow-back-up" />
          </button>
        ) : null,
    },
  ];

  return (
    <div className="card">
      <div className="card-body" ref={boxRef}>
        <div className="d-flex flex-wrap gap-3 align-items-end justify-content-between mb-3">
          <div>
            <h5 className="mb-1">
              Entries of {filter.bank} ({rows.length})
            </h5>
            <div className="text-muted small">
              {isoText(filter.from)} to {isoText(filter.to)}, with the entries not reconciled before.
            </div>
            {list.more && (
              <div className="text-warning small mt-1">
                Showing the newest {rows.length} of {list.total} entries: older ones not reconciled aren&apos;t listed.
              </div>
            )}
          </div>
          <div className="d-flex flex-wrap gap-3 align-items-end">
            <div style={{ width: "190px" }}>
              <label className="form-label">Statement date for new ticks</label>
              <SDLCalendar
                value={isoToDate(fillDate)}
                onChange={(d) => setFillDate(d ? toISODate(d) : "")}
                allowAllDates
                showHolidays={false}
                maxDate={new Date()}
                disabled={lock}
              />
            </div>
            <div className="form-check mb-2">
              <input
                id="epp-br-only"
                type="checkbox"
                className="form-check-input"
                checked={onlyTicked}
                onChange={(event) => setOnlyTicked(event.target.checked)}
              />
              <label className="form-check-label" htmlFor="epp-br-only">
                Ticked only ({ticked.length})
              </label>
            </div>
          </div>
        </div>
        <SDLDataTable
          data={shown}
          columns={columns}
          dataKey="id"
          rows={25}
          tableStyle={{ minWidth: "1100px" }}
          emptyMessage={onlyTicked ? "No entries ticked." : "No entries for these dates."}
        />
        <div className="d-flex flex-wrap gap-3 align-items-center justify-content-between mt-3">
          <div>
            <span className="text-muted me-2">Ticked</span>
            <strong>{ticked.length}</strong>
            <span className="text-muted ms-3 me-2">Amount</span>
            <strong>{money(total)}</strong>
          </div>
          <SaveButton type="button" isSubmitting={saving} disabled={busy || !ticked.length} onClick={save}>
            Save Reconciliation
          </SaveButton>
        </div>
        <div className="form-text">Saving is final: there is no authorization. A debit is reconciled for all that is left on it.</div>
      </div>
    </div>
  );
};

/** The page for one EPP year and site (remounted when they are changed). */
const BankRecoBody = ({ entry }) => {
  const [page, setPage] = useState(null); // getBankReco's data | { failed }
  const [applied, setApplied] = useState(null); // the filter of the list shown
  const [listKey, setListKey] = useState(0);

  useEffect(() => {
    let active = true;
    getBankReco()
      .then((res) => active && setPage(ok(res, "Unable to load the banks.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the banks." });
        setPage({ failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the banks. Please reload the page.</div>
        </div>
      </>
    );
  }
  return (
    <>
      <SetupHeader entry={entry} title={TITLE} />
      <FilterForm
        page={page}
        onLoaded={(data, filter) => {
          setPage(data);
          setApplied(filter);
          setListKey((n) => n + 1);
        }}
        onClear={() => {
          setApplied(null);
          setPage((p) => ({ ...p, list: undefined }));
        }}
      />
      {applied && page.list && (
        <RecoList
          key={listKey}
          list={page.list}
          filter={applied}
          busy={false}
          onDone={(data) => {
            setPage(data);
            setListKey((n) => n + 1);
          }}
        />
      )}
    </>
  );
};

const checkFilter = (v) => {
  const e = requireFields(v, { bank: "Please select the bank.", from: "Please enter the from date.", to: "Please enter the to date." });
  if (!e.from && !e.to && v.from > v.to) e.to = "The to date can't be before the from date.";
  return e;
};

/** Bank, dates and type of the entries to list. */
const FilterForm = ({ page, onLoaded, onClear }) => {
  const ctx = page.context;
  const monthStart = `${ctx.today.slice(0, 8)}01`;
  const [f, bindForm] = useCoaForm(
    { bank: page.banks.length === 1 ? page.banks[0].value : "", from: monthStart < ctx.yearStart ? ctx.yearStart : monthStart, to: ctx.today, type: "BOTH" },
    checkFilter,
    TITLE,
  );
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const e = checkFilter(f.values);
    if (Object.keys(e).length) {
      f.setErrors(e);
      focusFirstInvalid(null);
      return;
    }
    const filter = { ...f.values };
    setLoading(true);
    try {
      onLoaded(ok(await getBankReco(filter), "Unable to load the bank entries."), filter);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        f.setErrors(fe);
        focusFirstInvalid(null);
      } else handleError(error, { context: TITLE, fallback: "Unable to load the bank entries." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <div className="card-body">
        <form
          ref={bindForm}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            load();
          }}
        >
          <VendorGrid
            idPrefix="epp-br"
            fields={[
              ["bank", "Bank", "select", page.banks, true, "col-lg-4 col-md-6"],
              ["from", "From Date", "date", null, true, "col-lg-2 col-md-6"],
              ["to", "To Date", "date", null, true, "col-lg-2 col-md-6"],
              ["type", "Type", "select", page.types, false, "col-lg-4 col-md-6"],
            ]}
            values={f.values}
            setField={f.setField}
            errors={f.errors}
            disabled={loading}
          />
          <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <i className="ti ti-search me-1" />
              {loading ? "Loading..." : "Get Data"}
            </button>
            <CancelButton
              onClick={() => {
                f.reset();
                onClear();
              }}
              disabled={loading}
            />
          </div>
          <p className="text-muted small mt-2 mb-0 text-center">
            {ctx.year} · Site {ctx.site}
          </p>
        </form>
      </div>
    </div>
  );
};

/*
 * EPP > Accounts > Voucher > Bank Reconciliation (old banktran_log.php): the bank book entries of a
 * bank of the site, ticked off against the bank statement with the statement date, or marked as
 * not reconciled again. Saved straight away: no authorization (as before).
 */
const EppBankReco = ({ entry }) => {
  const version = useEppContextVersion();
  return <BankRecoBody key={version} entry={entry} />;
};

export default EppBankReco;
