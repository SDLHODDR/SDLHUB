import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { fetchFieldUpload, getFieldUpload, processFieldUpload } from "../../services/eppAttendanceService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { SelectField } from "./AttendanceFields";
import { fieldErrors, showDate, showDay } from "./attendanceUtils";
import "./eppAttendance.css";

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/*
 * EPP > Admin > Attendance > Field Upload (old attendance.php, "Field Attendance").
 * Pick the month and division, then Get Data: the field staff's attendance waiting in TeamSDL
 * is brought into EPP (what came is noted above the table, no popup) and the month's field
 * attendance is shown by employee (click an
 * employee to see the days). Process submits the database job that turns it into attendance;
 * the result is ready a few minutes later.
 */
const EppFieldUpload = ({ entry }) => {
  const [setup, setSetup] = useState(null); // {months, current, divisions}
  const [filters, setFilters] = useState({ prd: "", divsn: "" });
  const [errors, setErrors] = useState({});
  const [grid, setGrid] = useState(null); // {prd, divsn, count, employees}
  const [open, setOpen] = useState({}); // emp -> true
  const [synced, setSynced] = useState(""); // what Get Data brought from TeamSDL (shown above the table)
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const formRef = useRef(null);

  useEffect(() => {
    let active = true;
    getFieldUpload()
      .then((res) => {
        const data = ok(res, "Unable to load the page.");
        if (!active) return;
        setSetup(data);
        setFilters((prev) => ({ ...prev, prd: data.current }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load field upload", fallback: "Unable to load the page." });
        setSetup({ months: [], divisions: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const setFilter = (name, value) => {
    setFilters((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const show = async (key) => {
    setGrid(ok(await getFieldUpload(key), "Unable to load the field attendance."));
    setOpen({});
  };

  // Get Data: bring the month from TeamSDL, then show EPP's copy.
  const handleGet = async () => {
    const next = {};
    if (!filters.prd) next.prd = "Please select the month.";
    if (!filters.divsn) next.divsn = "Please select the division.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const key = { ...filters };
    setLoading(true);
    setSynced("");
    try {
      const res = await fetchFieldUpload(key);
      ok(res, "Unable to bring the field attendance.");
      setSynced(res.message);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
        setLoading(false);
        return;
      }
      handleError(error, { context: "Get field attendance", fallback: "Unable to bring the field attendance." });
    }
    try {
      await show(key);
    } catch (error) {
      handleError(error, { context: "Load field attendance", fallback: "Unable to load the field attendance." });
    } finally {
      setLoading(false);
    }
  };

  const handleProcess = async () => {
    if (processing || !grid) return;
    const month = setup.months.find((m) => m.value === grid.prd)?.label || grid.prd;
    const divsn = setup.divisions.find((d) => d.value === grid.divsn)?.label || grid.divsn;
    const yes = await confirmAction(
      `Process the field attendance of ${divsn} for ${month}?`,
      "A database job turns it into attendance; the result is ready in a few minutes.",
    );
    if (!yes) return;
    setProcessing(true);
    try {
      const res = await processFieldUpload({ prd: grid.prd, divsn: grid.divsn });
      ok(res, "Unable to process.");
      notifySuccess(res.message);
    } catch (error) {
      handleError(error, { context: "Process field attendance", fallback: "Unable to process." });
    } finally {
      setProcessing(false);
    }
  };

  const pageTitle = entry?.screen.name || "Field Upload";
  if (setup === null) return <SDLPageLoader />;

  const allOpen = grid?.employees.length > 0 && grid.employees.every((e) => open[e.emp]);
  const monthLabel = setup.months.find((m) => m.value === grid?.prd)?.label || grid?.prd;
  const divsnLabel = setup.divisions.find((d) => d.value === grid?.divsn)?.label || grid?.divsn;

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
            <div className="col-lg-3 col-md-4">
              <SelectField
                label="Month"
                required
                value={filters.prd}
                options={setup.months}
                onChange={(v) => setFilter("prd", v)}
                error={errors.prd}
              />
            </div>
            <div className="col-lg-3 col-md-4">
              <SelectField
                label="Division"
                required
                value={filters.divsn}
                options={setup.divisions}
                onChange={(v) => setFilter("divsn", v)}
                error={errors.divsn}
              />
            </div>
            <div className="col-lg-3 col-md-4">
              <label className="form-label d-none d-md-block">&nbsp;</label>
              <div className="epp-att-btns">
                <button type="submit" className="btn btn-primary" disabled={loading || processing || setup.failed}>
                  {loading ? "Loading..." : "Get Data"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilters({ prd: setup.current || "", divsn: "" });
                    setGrid(null);
                    setSynced("");
                    setErrors({});
                  }}
                  disabled={loading || processing}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>

          {grid && (
            <div className="epp-reg-box">
              <div className="epp-day-nav">
                <div className="epp-day-title">
                  <span className="epp-day-date">{monthLabel}</span>
                  <span className="epp-day-sep">·</span>
                  {divsnLabel}
                  <span className="epp-day-count">
                    {grid.employees.length} employees · {grid.count} days
                  </span>
                </div>
                {grid.employees.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm epp-day-navbtn"
                    onClick={() => setOpen(allOpen ? {} : Object.fromEntries(grid.employees.map((e) => [e.emp, true])))}
                  >
                    {allOpen ? "Collapse all" : "Expand all"}
                  </button>
                )}
              </div>

              {synced && !loading && <div className="epp-att-note mb-2">TeamSDL: {synced}</div>}

              <div className="epp-day-wrap epp-reg-wrap">
                <table className="table epp-day-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Date</th>
                      <th className="ctr">In Time</th>
                      <th className="ctr">Out Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && (
                      <tr>
                        <td colSpan={4} className="text-center text-muted py-4">
                          Loading...
                        </td>
                      </tr>
                    )}
                    {!loading && grid.employees.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center text-muted py-4">
                          Data not found
                        </td>
                      </tr>
                    )}
                    {!loading &&
                      grid.employees.flatMap((e) => [
                        <tr
                          key={`g-${e.emp}`}
                          className="epp-day-dept epp-fu-grp"
                          onClick={() => setOpen((prev) => ({ ...prev, [e.emp]: !prev[e.emp] }))}
                        >
                          <td colSpan={4}>
                            <i className={`ti ti-chevron-${open[e.emp] ? "down" : "right"} me-1`} />
                            {e.emp} - {e.name}
                            <span className="epp-day-dept-n">{e.rows.length}</span>
                          </td>
                        </tr>,
                        ...(open[e.emp]
                          ? e.rows.map((r) => (
                              <tr key={`${e.emp}|${r.date}`}>
                                <td className="text-muted">{e.emp}</td>
                                <td title={showDay(r.date)}>{showDate(r.date)}</td>
                                <td className="ctr">{r.inTime || <span className="epp-day-nil">-</span>}</td>
                                <td className="ctr">{r.outTime || <span className="epp-day-nil">-</span>}</td>
                              </tr>
                            ))
                          : []),
                      ])}
                  </tbody>
                </table>
              </div>

              {grid.employees.length > 0 && (
                <div className="epp-reg-actions">
                  <button type="button" className="btn btn-success" onClick={handleProcess} disabled={processing || loading}>
                    {processing ? "Submitting..." : "Process"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppFieldUpload;
