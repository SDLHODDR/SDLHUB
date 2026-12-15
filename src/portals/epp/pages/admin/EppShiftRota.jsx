import { Fragment, useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { getShiftRota, getShiftRotaSetup, saveShiftRota } from "../../services/eppShiftRotaService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import VendorField from "../vendor/common/VendorField";
import { showIso } from "./holiday/holidayDates";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./shiftRota/eppShiftRota.css";

const EMPTY = { from: "", to: "", groups: [] };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekday = (iso) => WEEKDAYS[new Date(`${iso}T00:00:00`).getDay()];
const dayCount = (from, to) => Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000) + 1;
const key = (emp, date) => `${emp}|${date}`;

/*
 * EPP > Admin > Masters > Emp. Shifts Rota (old emp_shift_rota.php, BCS_EMPLOYEE_SHIFTS):
 * pick up to 7 days and the payroll groups, Get Data, then set each employee's shift per day.
 * Picking a shift also fills the later days of the row that are still Not Assigned (as
 * before). Days on leave show "Leave"; days already marked present are locked. Save saves the
 * changed days.
 */
const EppShiftRota = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [rota, setRota] = useState(null);
  const [edits, setEdits] = useState({}); // { "emp|date": shift ("" = not assigned) }
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getShiftRotaSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the shift rota.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load shift rota", fallback: "Unable to load the shift rota." });
        setSetup({ canEdit: false, groups: [], shifts: [], maxDays: 7, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const shiftTime = useMemo(() => Object.fromEntries((setup?.shifts || []).map((s) => [s.value, s.time])), [setup]);

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const filtersOf = (rotaData) => ({
    from: rotaData.from,
    to: rotaData.to,
    groups: rotaData.groups.map((g) => g.code),
  });

  const getData = async () => {
    if (loading) return;
    const next = {};
    if (!values.from) next.from = "Please select the from date.";
    if (!values.to) next.to = "Please select the to date.";
    if (!values.groups.length) next.groups = "Please select the payroll group.";
    if (values.from && values.to) {
      if (values.to < values.from) next.to = "To date can't be before the from date.";
      else if (dayCount(values.from, values.to) > (setup.maxDays || 7))
        next.to = `The dates can cover at most ${setup.maxDays || 7} days.`;
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    setLoading(true);
    try {
      const res = await getShiftRota(values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to load the rota."), { data: res });
      setRota(res.data);
      setEdits({});
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Load rota", fallback: "Unable to load the rota." });
    } finally {
      setLoading(false);
    }
  };

  const clearAll = () => {
    setValues(EMPTY);
    setErrors({});
    setRota(null);
    setEdits({});
  };

  const valueOf = (emp, date) => edits[key(emp.code, date)] ?? emp.days[date].shift;

  // A day's shift; the later open days of the row still Not Assigned take it too (as before).
  const pick = (emp, index, shift) => {
    setEdits((prev) => {
      const next = { ...prev, [key(emp.code, rota.dates[index])]: shift };
      if (shift) {
        rota.dates.slice(index + 1).forEach((date) => {
          const k = key(emp.code, date);
          if (emp.days[date].state === "open" && !(next[k] ?? emp.days[date].shift)) next[k] = shift;
        });
      }
      return next;
    });
  };

  const changed = useMemo(() => {
    if (!rota) return [];
    const byCode = Object.fromEntries(rota.employees.map((e) => [e.code, e]));
    return Object.entries(edits)
      .map(([k, shift]) => {
        const [emp, date] = k.split("|");
        return { emp, date, shift, before: byCode[emp]?.days[date]?.shift ?? "" };
      })
      .filter((c) => c.shift !== c.before);
  }, [rota, edits]);
  const changedKeys = new Set(changed.map((c) => key(c.emp, c.date)));

  const handleSave = async () => {
    if (saving || !changed.length) return;
    setSaving(true);
    try {
      const res = await saveShiftRota(
        filtersOf(rota),
        changed.map(({ emp, date, shift }) => ({ emp, date, shift })),
      );
      if (!res?.status) throw new Error(res?.message || "Unable to save.");
      notifySuccess(res.message || "Saved.");
      setRota(res.data);
      setEdits({});
    } catch (error) {
      handleError(error, { context: "Save shift rota", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "Employee Shift ROTA";
  if (setup === null) return <SDLPageLoader />;
  const readOnly = !setup.canEdit || setup.failed;

  const shiftCell = (code) =>
    code ? (
      <>
        <b>{code}</b>
        {shiftTime[code] && <div className="epp-rota-time">({shiftTime[code]})</div>}
      </>
    ) : (
      <span className="text-muted">-</span>
    );

  let serial = 0;
  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Admin" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              Employee Shift ROTA
              {rota && <span className="epp-mst-count">{rota.employees.length}</span>}
            </h5>
            <div className="epp-mst-actions">
              <EppChangeLogButton screen="emp_shift_rota" />
            </div>
          </div>

          <form
            noValidate
            className="epp-vnd-inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              getData();
            }}
          >
            <div className="row g-3 align-items-start">
              <div className="col-xl-2 col-md-3 col-sm-6">
                <VendorField
                  type="date"
                  name="from"
                  label="From Date"
                  value={values.from}
                  onChange={setField}
                  required
                  error={errors.from}
                  disabled={loading || setup.failed}
                  idPrefix="epp-rota"
                />
              </div>
              <div className="col-xl-2 col-md-3 col-sm-6">
                <VendorField
                  type="date"
                  name="to"
                  label="To Date"
                  value={values.to}
                  onChange={setField}
                  required
                  error={errors.to}
                  disabled={loading || setup.failed}
                  idPrefix="epp-rota"
                />
              </div>
              <div className="col-xl-5 col-md-6">
                <VendorField
                  type="multi"
                  name="groups"
                  label="Payroll Group"
                  value={values.groups}
                  onChange={setField}
                  options={setup.groups}
                  required
                  error={errors.groups}
                  disabled={loading || setup.failed}
                  idPrefix="epp-rota"
                />
              </div>
              <div className="col-xl-3 col-md-12 epp-rota-get">
                <SaveButton type="submit" onClick={undefined} isSubmitting={loading} disabled={setup.failed}>
                  Get Data
                </SaveButton>
                <CancelButton onClick={clearAll} disabled={loading || saving} />
              </div>
            </div>
            <div className="form-text mt-2">Up to {setup.maxDays || 7} days at a time.</div>
          </form>

          {loading && <SDLPageLoader />}

          {!loading && rota && !rota.employees.length && (
            <div className="text-center text-muted py-5">No active employees in the selected payroll groups.</div>
          )}

          {!loading && rota && rota.employees.length > 0 && (
            <>
              <div className="epp-rota-legend">
                <span>
                  <i className="is-leave" /> Leave
                </span>
                <span>
                  <i className="is-locked" /> Attendance marked (locked)
                </span>
                <span>
                  <i className="is-changed" /> Changed, not saved
                </span>
              </div>
              <div className="epp-rota-wrap">
                {/* Fixed widths for the frozen columns (their sticky offsets in the CSS match), the days share the rest. */}
                <table className="epp-rota" style={{ minWidth: 400 + rota.dates.length * 150 }}>
                  <colgroup>
                    <col style={{ width: 44 }} />
                    <col style={{ width: 76 }} />
                    <col style={{ width: 170 }} />
                    <col style={{ width: 110 }} />
                    {rota.dates.map((d) => (
                      <col key={d} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="c-no">#</th>
                      <th className="c-code">Emp Code</th>
                      <th className="c-name">Employee Name</th>
                      <th className="c-prev">Previous Shift</th>
                      {rota.dates.map((d) => (
                        <th key={d} className="c-day">
                          {showIso(d)}
                          <div className="epp-rota-weekday">{weekday(d)}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rota.groups.map((g) => {
                      const emps = rota.employees.filter((e) => e.group === g.code);
                      if (!emps.length) return null;
                      return (
                        <Fragment key={g.code}>
                          <tr className="epp-rota-group">
                            <td colSpan={4 + rota.dates.length}>
                              {g.label}
                              <span className="epp-mst-count ms-2">{emps.length}</span>
                            </td>
                          </tr>
                          {emps.map((emp) => {
                            serial += 1;
                            return (
                              <tr key={emp.code}>
                                <td className="c-no">{serial}</td>
                                <td className="c-code">{emp.code}</td>
                                <td className="c-name">{emp.name}</td>
                                <td className="c-prev">{shiftCell(emp.previous)}</td>
                                {rota.dates.map((date, index) => {
                                  const day = emp.days[date];
                                  if (day.state === "leave")
                                    return (
                                      <td key={date} className="c-day is-leave">
                                        Leave
                                      </td>
                                    );
                                  const value = valueOf(emp, date);
                                  const locked = day.state === "locked" || readOnly;
                                  return (
                                    <td
                                      key={date}
                                      className={`c-day${day.state === "locked" ? " is-locked" : ""}${changedKeys.has(key(emp.code, date)) ? " is-changed" : ""}`}
                                      title={day.state === "locked" ? "Attendance already marked present" : undefined}
                                    >
                                      <select
                                        className="form-select form-select-sm"
                                        value={value}
                                        onChange={(event) => pick(emp, index, event.target.value)}
                                        disabled={locked || saving}
                                        aria-label={`${emp.name} ${showIso(date)}`}
                                      >
                                        <option value="">NOT ASSIGNED</option>
                                        {value && !shiftTime[value] && <option value={value}>{value}</option>}
                                        {setup.shifts.map((s) => (
                                          <option key={s.value} value={s.value}>
                                            {s.label}
                                          </option>
                                        ))}
                                      </select>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {!readOnly && (
                <div className="epp-vnd-form-actions mt-3">
                  <SaveButton onClick={handleSave} isSubmitting={saving} disabled={!changed.length}>
                    {changed.length ? `Save (${changed.length})` : "Save"}
                  </SaveButton>
                  <CancelButton onClick={() => setEdits({})} disabled={saving || !changed.length} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppShiftRota;
