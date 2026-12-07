import { useCallback, useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  deleteDailyAttendance,
  getDailyAttendance,
  getDailyAttendanceSetup,
} from "../../services/eppAttendanceService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { DateField, SelectField } from "./AttendanceFields";
import AttendancePopup from "./AttendancePopup";
import { ApplyActions, AttendanceLegend, DayCells } from "./attendanceGrid";
import { addDays, DAY_HEADS, fieldErrors, rowStripe, showDay } from "./attendanceUtils";
import "./eppAttendance.css";

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/*
 * EPP > Admin > Attendance > Daily Attendance (old emp_attendance_day.php).
 * Pick a date, site and payroll group, then Get Data: the day's attendance of the group's
 * employees by department, with the day's status worked out as on the old page (colour per
 * status). The arrows move a day back / forward. For groups the user has attendance access
 * to: Regularize, Leave, Tour and Attendance (in / out time) popups, and Delete clears the
 * whole day.
 */
const EppDailyAttendance = ({ entry }) => {
  const [setup, setSetup] = useState(null); // {sites, groups, shifts, yesterday}
  const [filters, setFilters] = useState({ date: "", site: "", group: "" });
  const [groups, setGroups] = useState([]);
  const [errors, setErrors] = useState({});
  const [grid, setGrid] = useState(null); // response of getDailyAttendance
  const [loading, setLoading] = useState(false);
  const [popup, setPopup] = useState(null); // {kind, row, date}
  const [deleting, setDeleting] = useState("");
  const formRef = useRef(null);

  useEffect(() => {
    let active = true;
    getDailyAttendanceSetup()
      .then((res) => {
        const data = ok(res, "Unable to load the page.");
        if (!active) return;
        setSetup(data);
        setFilters((prev) => ({ ...prev, date: data.yesterday }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load daily attendance", fallback: "Unable to load the page." });
        setSetup({ sites: [], groups: [], shifts: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  // Groups of the site on the date.
  const loadGroups = async (site, date) => {
    setGroups([]);
    if (!site || !date) return;
    try {
      setGroups(ok(await getDailyAttendanceSetup(site, date), "Unable to load the groups.").groups);
    } catch (error) {
      handleError(error, { context: "Load groups", fallback: "Unable to load the groups." });
    }
  };

  const setFilter = (name, value) => {
    const next = { ...filters, [name]: value };
    if (name === "site") next.group = "";
    setFilters(next);
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (name === "site" || (name === "date" && filters.site)) loadGroups(next.site, next.date);
  };

  const load = useCallback(async ({ date, site, group }) => {
    setLoading(true);
    try {
      setGrid(ok(await getDailyAttendance(site, date, group), "Unable to load the attendance."));
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Load daily attendance", fallback: "Unable to load the attendance." });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleGet = () => {
    const next = {};
    if (!filters.date) next.date = "Please select the date.";
    if (!filters.site) next.site = "Please select the site.";
    if (!filters.group) next.group = "Please select the group.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    load(filters);
  };

  // Previous / next day of the loaded grid.
  const moveDay = (step) => {
    if (!grid) return;
    const date = addDays(grid.date, step);
    setFilters((prev) => ({ ...prev, date }));
    load({ date, site: grid.site, group: grid.group });
  };

  const reload = () => grid && load({ date: grid.date, site: grid.site, group: grid.group });

  const handleDelete = async (row) => {
    if (deleting) return;
    const yes = await confirmAction(
      `Delete ${row.emp}'s attendance for ${showDay(grid.date)}?`,
      "The day's attendance, regularization, tour and leave starting that day are deleted (authorized leave goes back to the balance). This can't be undone.",
    );
    if (!yes) return;
    setDeleting(row.emp);
    try {
      const res = await deleteDailyAttendance("day", row.emp, grid.date);
      ok(res, "Unable to delete.");
      notifySuccess(res.message);
      reload();
    } catch (error) {
      handleError(error, { context: "Delete attendance", fallback: "Unable to delete." });
    } finally {
      setDeleting("");
    }
  };

  const pageTitle = entry?.screen.name || "Daily Attendance";
  if (setup === null) return <SDLPageLoader />;

  const access = Boolean(grid?.access);
  const cols = access ? 11 : 10;
  const groupLabel = groups.find((g) => g.value === grid?.group)?.label || grid?.group;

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
          <form
            ref={formRef}
            className="row g-3 mb-2"
            onSubmit={(event) => {
              event.preventDefault();
              handleGet();
            }}
            noValidate
          >
            <div className="col-lg-2 col-md-4">
              <DateField label="Date" required value={filters.date} onChange={(v) => setFilter("date", v)} error={errors.date} />
            </div>
            <div className="col-lg-3 col-md-4">
              <SelectField
                label="Site Code"
                required
                value={filters.site}
                options={setup.sites}
                onChange={(v) => setFilter("site", v)}
                error={errors.site}
              />
            </div>
            <div className="col-lg-4 col-md-4">
              <SelectField
                label="Group"
                required
                value={filters.group}
                options={groups}
                onChange={(v) => setFilter("group", v)}
                error={errors.group}
                disabled={!filters.site}
                placeholder={filters.site ? "Please Select" : "Select the site first"}
              />
            </div>
            <div className="col-lg-3 col-md-12">
              <label className="form-label d-none d-lg-block">&nbsp;</label>
              <div className="epp-att-btns">
                <button type="submit" className="btn btn-primary" disabled={loading || setup.failed}>
                  {loading ? "Loading..." : "Get Data"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilters({ date: setup.yesterday || "", site: "", group: "" });
                    setGroups([]);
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
                <button type="button" className="btn btn-sm epp-day-navbtn" onClick={() => moveDay(-1)} disabled={loading}>
                  &lsaquo; Previous day
                </button>
                <div className="epp-day-title">
                  <span className="epp-day-date">{showDay(grid.date)}</span>
                  <span className="epp-day-sep">·</span>
                  {grid.site}
                  <span className="epp-day-sep">·</span>
                  {groupLabel}
                  <span className="epp-day-count">{grid.count} employees</span>
                </div>
                <button type="button" className="btn btn-sm epp-day-navbtn" onClick={() => moveDay(1)} disabled={loading}>
                  Next day &rsaquo;
                </button>
              </div>

              <AttendanceLegend note={access ? "" : "View only: you have no attendance access to this group."} />

              <div className="epp-day-wrap">
                <table className="table epp-day-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Employee</th>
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
                    {!loading && grid.depts.length === 0 && (
                      <tr>
                        <td colSpan={cols} className="text-center text-muted py-4">
                          No data found
                        </td>
                      </tr>
                    )}
                    {!loading &&
                      grid.depts.flatMap((dept) => [
                        <tr key={`d-${dept.dept}`} className="epp-day-dept">
                          <td colSpan={cols}>
                            {dept.deptName || dept.dept || "No department"}
                            <span className="epp-day-dept-n">{dept.rows.length}</span>
                          </td>
                        </tr>,
                        ...dept.rows.map((row) => (
                          <tr key={row.emp} style={rowStripe(row)}>
                            <td className="epp-day-code">
                              <div className="fw-semibold">{row.emp}</div>
                              {row.shift && <div className="epp-day-shift">{row.shift}</div>}
                            </td>
                            <td className="epp-day-name">{row.name}</td>
                            <DayCells row={row} />
                            {access && (
                              <ApplyActions
                                row={row}
                                kinds={["regl", "leave", "tour", "attd"]}
                                onAction={(kind, r) => setPopup({ kind, row: r, date: grid.date })}
                                onDelete={handleDelete}
                                deleting={deleting === row.emp}
                                busy={Boolean(deleting)}
                                deleteLabel={`Delete ${row.emp}'s day`}
                              />
                            )}
                          </tr>
                        )),
                      ])}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {grid && (
        <AttendancePopup
          popup={popup}
          screen="day"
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

export default EppDailyAttendance;
