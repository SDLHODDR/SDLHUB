import { useCallback, useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  deleteDailyAttendance,
  getEmployeeAttendance,
  getEmployeeAttendanceSetup,
} from "../../services/eppAttendanceService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { SelectField } from "./AttendanceFields";
import AttendancePopup from "./AttendancePopup";
import { ApplyActions, AttendanceLegend, DayCells } from "./attendanceGrid";
import { DAY_HEADS, fieldErrors, rowStripe, showDate, showDay } from "./attendanceUtils";
import "./eppAttendance.css";

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

const EMPTY = { prd: "", site: "", dept: "", emp: "" };

/*
 * EPP > Admin > Attendance > Employee Attendance (old emp_attendance.php).
 * Pick a month, site, department and employee (or find the employee by name), then Get Data:
 * the employee's month day by day, with the day's status worked out as on the old page, the
 * shift and the month's total days. The arrows move a month back / forward (within the
 * accounting year). When the user has attendance access to the employee's payroll group:
 * Regularize, Leave, Tour and Attendance popups per day, and Delete clears the whole day.
 */
const EppEmployeeAttendance = ({ entry }) => {
  const [setup, setSetup] = useState(null); // {months, current, sites, shifts, find}
  const [filters, setFilters] = useState(EMPTY);
  const [lists, setLists] = useState({ depts: [], employees: [] });
  const [errors, setErrors] = useState({});
  const [grid, setGrid] = useState(null); // response of getEmployeeAttendance
  const [loading, setLoading] = useState(false);
  const [popup, setPopup] = useState(null);
  const [deleting, setDeleting] = useState("");
  const formRef = useRef(null);

  useEffect(() => {
    let active = true;
    getEmployeeAttendanceSetup()
      .then((res) => {
        const data = ok(res, "Unable to load the page.");
        if (!active) return;
        setSetup(data);
        setFilters((prev) => ({ ...prev, prd: data.current }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load employee attendance", fallback: "Unable to load the page." });
        setSetup({ months: [], sites: [], shifts: [], find: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  // Departments (site + month) and employees (+ department).
  const loadLists = async ({ site, prd, dept }) => {
    if (!site || !prd) {
      setLists({ depts: [], employees: [] });
      return;
    }
    try {
      const data = ok(await getEmployeeAttendanceSetup({ site, prd, dept }), "Unable to load the departments.");
      setLists({ depts: data.depts, employees: data.employees });
    } catch (error) {
      handleError(error, { context: "Load departments", fallback: "Unable to load the departments." });
    }
  };

  const setFilter = (name, value) => {
    const next = { ...filters, [name]: value };
    if (name === "site") {
      next.dept = "";
      next.emp = "";
    }
    if (name === "dept") next.emp = "";
    setFilters(next);
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (name === "site" || name === "dept" || (name === "prd" && next.site)) {
      if (name !== "prd") setLists((prev) => ({ depts: name === "site" ? [] : prev.depts, employees: [] }));
      loadLists(next);
    }
  };

  const load = useCallback(async (emp, prd) => {
    setLoading(true);
    try {
      const data = ok(await getEmployeeAttendance(emp, prd), "Unable to load the attendance.");
      setGrid(data);
      return data;
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Load employee attendance", fallback: "Unable to load the attendance." });
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const handleGet = () => {
    const next = {};
    if (!filters.prd) next.prd = "Please select the month.";
    if (!filters.site) next.site = "Please select the site.";
    if (!filters.dept) next.dept = "Please select the department.";
    if (!filters.emp) next.emp = "Please select the employee.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    load(filters.emp, filters.prd);
  };

  // Find by name: load the month, then fill the pickers from the employee.
  const handleFind = async (emp) => {
    if (!emp) return;
    const prd = filters.prd || setup.current;
    setErrors({});
    const data = await load(emp, prd);
    if (!data) return;
    const next = { prd, site: data.employee.site, dept: data.employee.dept, emp: data.employee.code };
    setFilters(next);
    loadLists(next);
  };

  const moveMonth = (prd) => {
    if (!grid || !prd) return;
    setFilters((prev) => ({ ...prev, prd }));
    load(grid.employee.code, prd);
  };

  const reload = () => grid && load(grid.employee.code, grid.prd);

  const handleDelete = async (row) => {
    if (deleting) return;
    const yes = await confirmAction(
      `Delete ${grid.employee.code}'s attendance for ${showDay(row.date)}?`,
      "The day's attendance, regularization, tour and leave starting that day are deleted (authorized leave goes back to the balance). This can't be undone.",
    );
    if (!yes) return;
    setDeleting(row.date);
    try {
      const res = await deleteDailyAttendance("emp", grid.employee.code, row.date);
      ok(res, "Unable to delete.");
      notifySuccess(res.message);
      reload();
    } catch (error) {
      handleError(error, { context: "Delete attendance", fallback: "Unable to delete." });
    } finally {
      setDeleting("");
    }
  };

  const pageTitle = entry?.screen.name || "Employee Attendance";
  if (setup === null) return <SDLPageLoader />;

  const access = Boolean(grid?.access);
  const cols = access ? 11 : 10;
  const emp = grid?.employee;
  const totalDays = grid ? grid.rows.reduce((sum, r) => sum + (Number(r.days) || 0), 0) : 0;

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
            { text: entry?.menu.name || "Attendance" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          {setup.find?.length > 0 && (
            <div className="row mb-3">
              <div className="col-lg-4 col-md-6 ms-auto">
                <SelectField
                  value=""
                  options={setup.find}
                  onChange={handleFind}
                  placeholder="Find employee by code / name"
                  disabled={loading}
                />
              </div>
            </div>
          )}

          <form
            ref={formRef}
            className="row g-3 mb-2"
            onSubmit={(event) => {
              event.preventDefault();
              handleGet();
            }}
            noValidate
          >
            <div className="col-lg-2 col-md-3">
              <SelectField
                label="Month"
                required
                value={filters.prd}
                options={setup.months}
                onChange={(v) => setFilter("prd", v)}
                error={errors.prd}
              />
            </div>
            <div className="col-lg-2 col-md-3">
              <SelectField
                label="Site Code"
                required
                value={filters.site}
                options={setup.sites}
                onChange={(v) => setFilter("site", v)}
                error={errors.site}
              />
            </div>
            <div className="col-lg-3 col-md-6">
              <SelectField
                label="Department"
                required
                value={filters.dept}
                options={lists.depts}
                onChange={(v) => setFilter("dept", v)}
                error={errors.dept}
                disabled={!filters.site}
                placeholder={filters.site ? "Please Select" : "Select the site first"}
              />
            </div>
            <div className="col-lg-3 col-md-6">
              <SelectField
                label="Employee"
                required
                value={filters.emp}
                options={lists.employees}
                onChange={(v) => setFilter("emp", v)}
                error={errors.emp}
                disabled={!filters.dept}
                placeholder={filters.dept ? "Please Select" : "Select the department first"}
              />
            </div>
            <div className="col-lg-2 col-md-6">
              <label className="form-label d-none d-lg-block">&nbsp;</label>
              <div className="epp-att-btns">
                <button type="submit" className="btn btn-primary" disabled={loading || setup.failed}>
                  {loading ? "Loading..." : "Get Data"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilters({ ...EMPTY, prd: setup.current || "" });
                    setLists({ depts: [], employees: [] });
                    setGrid(null);
                    setErrors({});
                  }}
                  disabled={loading}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>

          {grid && (
            <>
              <div className="epp-day-nav">
                <button
                  type="button"
                  className="btn btn-sm epp-day-navbtn"
                  onClick={() => moveMonth(grid.prev)}
                  disabled={loading || !grid.prev}
                >
                  &lsaquo; Previous month
                </button>
                <div className="epp-day-title">
                  <span className="epp-day-date">{grid.monthLabel}</span>
                  <span className="epp-day-sep">·</span>
                  {emp.code} - {emp.name}
                </div>
                <button
                  type="button"
                  className="btn btn-sm epp-day-navbtn"
                  onClick={() => moveMonth(grid.next)}
                  disabled={loading || !grid.next}
                >
                  Next month &rsaquo;
                </button>
              </div>

              <div className="epp-emp-info">
                <span>
                  <b>Site</b>
                  {emp.site}
                </span>
                <span>
                  <b>Department</b>
                  {emp.deptName || emp.dept || "-"}
                </span>
                {emp.doj && (
                  <span>
                    <b>Joined</b>
                    {showDate(emp.doj)}
                  </span>
                )}
                {grid.shift ? (
                  <>
                    <span>
                      <b>Shift</b>
                      {grid.shift.label}
                      {grid.shift.start && ` (${grid.shift.start} – ${grid.shift.end})`}
                    </span>
                    {grid.shift.fdayHrs && (
                      <span>
                        <b>Full day</b>
                        {grid.shift.fdayHrs} hrs
                      </span>
                    )}
                    {grid.shift.graceHrs && (
                      <span>
                        <b>Grace</b>
                        {grid.shift.graceHrs}
                        {grid.shift.graceTimes && ` × ${grid.shift.graceTimes} times`}
                      </span>
                    )}
                  </>
                ) : (
                  <span>
                    <b>Shift</b>-
                  </span>
                )}
              </div>

              <AttendanceLegend note={access ? "" : "View only: you have no attendance access to this employee's group."} />

              <div className="epp-day-wrap">
                <table className="table epp-day-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th className="ctr">Shift</th>
                      {DAY_HEADS.map((h) => (
                        <th key={h} className="ctr">
                          {h}
                        </th>
                      ))}
                      <th>Description</th>
                      {access && <th className="ctr">Apply For</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {loading && (
                      <tr>
                        <td colSpan={cols} className="text-center text-muted py-4">
                          Loading...
                        </td>
                      </tr>
                    )}
                    {!loading &&
                      grid.rows.map((row) => (
                        <tr key={row.date} style={rowStripe(row)}>
                          <td className="epp-day-when">
                            <span className="fw-semibold">{showDate(row.date)}</span>
                            <span className="epp-day-wd">{showDay(row.date).slice(0, 3)}</span>
                          </td>
                          <td className="ctr">{row.shift || <span className="epp-day-nil">-</span>}</td>
                          <DayCells row={row} />
                          {access && (
                            <ApplyActions
                              row={row}
                              kinds={["regl", "leave", "tour", "attd"]}
                              onAction={(kind, r) =>
                                setPopup({ kind, row: { ...r, emp: emp.code, name: emp.name }, date: r.date })
                              }
                              onDelete={handleDelete}
                              deleting={deleting === row.date}
                              busy={Boolean(deleting)}
                              deleteLabel={`Delete ${showDate(row.date)}`}
                            />
                          )}
                        </tr>
                      ))}
                  </tbody>
                  {!loading && (
                    <tfoot>
                      <tr>
                        <td colSpan={8} className="text-end">
                          Total days
                        </td>
                        <td className="ctr">{Math.round(totalDays * 100) / 100}</td>
                        <td colSpan={cols - 9} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {grid && (
        <AttendancePopup
          popup={popup}
          screen="emp"
          shifts={setup.shifts}
          onClose={() => setPopup(null)}
          onSaved={() => {
            setPopup(null);
            reload();
          }}
        />
      )}
    </>
  );
};

export default EppEmployeeAttendance;
