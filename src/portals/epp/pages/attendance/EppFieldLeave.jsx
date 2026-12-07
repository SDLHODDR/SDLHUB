import { useCallback, useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { getFieldLeave, getFieldLeaveSetup } from "../../services/eppAttendanceService";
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

const COLS = 12;

/*
 * EPP > Admin > Attendance > Field Leave (old emp_attendance_leave.php).
 * Approved leave (N) of a month waiting to be authorized, at the site chosen at login, for the
 * payroll groups the user has payroll access to (one group, or all), by department. "Leave"
 * opens the leave popup, where Save authorizes it (the code can be changed) or Delete
 * removes it.
 */
const EppFieldLeave = ({ entry }) => {
  const [setup, setSetup] = useState(null); // {months, current, groups, site}
  const [filters, setFilters] = useState({ prd: "", group: "" });
  const [errors, setErrors] = useState({});
  const [grid, setGrid] = useState(null); // response of getFieldLeave
  const [loading, setLoading] = useState(false);
  const [popup, setPopup] = useState(null);
  const formRef = useRef(null);

  useEffect(() => {
    let active = true;
    getFieldLeaveSetup()
      .then((res) => {
        const data = ok(res, "Unable to load the page.");
        if (!active) return;
        setSetup(data);
        setFilters((prev) => ({ ...prev, prd: data.current }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load field leave", fallback: "Unable to load the page." });
        setSetup({ months: [], groups: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async ({ prd, group }) => {
    setLoading(true);
    try {
      setGrid({ ...ok(await getFieldLeave(prd, group), "Unable to load the field leave."), group });
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Load field leave", fallback: "Unable to load the field leave." });
    } finally {
      setLoading(false);
    }
  }, []);

  const setFilter = (name, value) => {
    setFilters((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleGet = () => {
    const next = {};
    if (!filters.prd) next.prd = "Please select the month.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    load(filters);
  };

  const pageTitle = entry?.screen.name || "Field Leave";
  if (setup === null) return <SDLPageLoader />;

  const monthLabel = setup.months.find((m) => m.value === grid?.prd)?.label || grid?.prd;
  const groupLabel = grid?.group ? setup.groups.find((g) => g.value === grid.group)?.label || grid.group : "All groups";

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
              <SelectField
                label="Month"
                required
                value={filters.prd}
                options={setup.months}
                onChange={(v) => setFilter("prd", v)}
                error={errors.prd}
              />
            </div>
            <div className="col-lg-4 col-md-5">
              <SelectField
                label="Group"
                value={filters.group}
                options={setup.groups}
                onChange={(v) => setFilter("group", v)}
                error={errors.group}
                placeholder="All groups"
                clearable
              />
            </div>
            <div className="col-lg-3 col-md-3">
              <label className="form-label d-none d-md-block">&nbsp;</label>
              <div className="epp-att-btns">
                <button type="submit" className="btn btn-primary" disabled={loading || setup.failed}>
                  {loading ? "Loading..." : "Get Data"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilters({ prd: setup.current || "", group: "" });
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
                <div className="epp-day-title">
                  <span className="epp-day-date">{monthLabel}</span>
                  <span className="epp-day-sep">·</span>
                  {grid.site}
                  <span className="epp-day-sep">·</span>
                  {groupLabel}
                  <span className="epp-day-count">{grid.count} leave day(s) to authorize</span>
                </div>
              </div>

              <AttendanceLegend />

              <div className="epp-day-wrap">
                <table className="table epp-day-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Employee</th>
                      <th>Date</th>
                      {DAY_HEADS.map((h) => (
                        <th key={h} className="ctr">
                          {h}
                        </th>
                      ))}
                      <th>Description</th>
                      <th className="ctr">Apply For</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && (
                      <tr>
                        <td colSpan={COLS} className="text-center text-muted py-4">
                          Loading...
                        </td>
                      </tr>
                    )}
                    {!loading && grid.depts.length === 0 && (
                      <tr>
                        <td colSpan={COLS} className="text-center text-muted py-4">
                          No leave waiting to be authorized
                        </td>
                      </tr>
                    )}
                    {!loading &&
                      grid.depts.flatMap((dept) => [
                        <tr key={`d-${dept.dept}`} className="epp-day-dept">
                          <td colSpan={COLS}>
                            {dept.deptName || dept.dept || "No department"}
                            <span className="epp-day-dept-n">{dept.rows.length}</span>
                          </td>
                        </tr>,
                        ...dept.rows.map((row) => (
                          <tr key={`${row.emp}|${row.date}`} style={rowStripe(row)}>
                            <td className="epp-day-code">
                              <div className="fw-semibold">{row.emp}</div>
                              {(row.shift || row.workShift) && <div className="epp-day-shift">{row.shift || row.workShift}</div>}
                            </td>
                            <td className="epp-day-name">{row.name}</td>
                            <td className="text-nowrap" title={showDay(row.date)}>
                              {showDate(row.date)}
                            </td>
                            <DayCells row={row} />
                            <ApplyActions
                              row={row}
                              kinds={["leave"]}
                              onAction={(kind, r) => setPopup({ kind, row: r, date: r.date })}
                            />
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
          screen="fieldleave"
          onClose={() => setPopup(null)}
          onSaved={() => {
            setPopup(null);
            load(grid);
          }}
        />
      )}
    </>
  );
};

export default EppFieldLeave;
