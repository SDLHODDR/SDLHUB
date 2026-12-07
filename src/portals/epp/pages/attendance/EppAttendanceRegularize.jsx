import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { getAttendanceRegularize, processAttendanceRegularize } from "../../services/eppAttendanceService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { DateField, FieldError, SelectField } from "./AttendanceFields";
import { fieldErrors, showDate } from "./attendanceUtils";
import "./eppAttendance.css";

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/*
 * EPP > Admin > Attendance > Attendance Regularize (old attendance_regularize.php).
 * Pick the dates, site and process group, then Get Data: the group's employees working there
 * for the whole range. Process marks the chosen employees present (full day) on every day of
 * the range as "Month Attendance Regularization"; Delete removes it. Holidays, authorized
 * leave, tours and other regularizations are left alone (worked out on the server).
 */
const EppAttendanceRegularize = ({ entry }) => {
  const [setup, setSetup] = useState(null); // {sites, today}
  const [filters, setFilters] = useState({ fr: "", to: "", site: "", group: "" });
  const [groups, setGroups] = useState([]);
  const [errors, setErrors] = useState({});
  const [list, setList] = useState(null); // {key: {site, group, fr, to}, employees}
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "A" | "D"
  const formRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    let active = true;
    getAttendanceRegularize()
      .then((res) => {
        const data = ok(res, "Unable to load the page.");
        if (!active) return;
        setSetup(data);
        setFilters((prev) => ({ ...prev, fr: data.today, to: data.today }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load attendance regularize", fallback: "Unable to load the page." });
        setSetup({ sites: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const loadGroups = async (site, to) => {
    setGroups([]);
    if (!site) return;
    try {
      setGroups(ok(await getAttendanceRegularize({ groups: 1, site, to }), "Unable to load the groups.").groups);
    } catch (error) {
      handleError(error, { context: "Load groups", fallback: "Unable to load the groups." });
    }
  };

  const setFilter = (name, value) => {
    const next = { ...filters, [name]: value };
    if (name === "site") next.group = "";
    setFilters(next);
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (name === "site" || (name === "to" && next.site && value)) loadGroups(next.site, next.to);
  };

  const load = async (key) => {
    setLoading(true);
    try {
      const data = ok(await getAttendanceRegularize(key), "Unable to load the employees.");
      setList({ key, employees: data.employees });
      setSelected([]);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else handleError(error, { context: "Load employees", fallback: "Unable to load the employees." });
    } finally {
      setLoading(false);
    }
  };

  const handleGet = () => {
    const next = {};
    if (!filters.fr) next.fr = "Please select the from date.";
    if (!filters.to) next.to = "Please select the to date.";
    else if (filters.fr && filters.to < filters.fr) next.to = "To date can't be before the from date.";
    if (!filters.site) next.site = "Please select the site.";
    if (!filters.group) next.group = "Please select the process group.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    load({ ...filters });
  };

  const toggle = (code) => {
    setSelected((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
    setErrors((prev) => ({ ...prev, emps: "" }));
  };
  const all = list?.employees.length > 0 && selected.length === list.employees.length;
  const toggleAll = () => {
    setSelected(all ? [] : list.employees.map((e) => e.code));
    setErrors((prev) => ({ ...prev, emps: "" }));
  };

  const handleProcess = async (action) => {
    if (busy || !list) return;
    if (!selected.length) {
      setErrors((prev) => ({ ...prev, emps: "Please select at least one employee." }));
      listRef.current?.querySelector("input[type=checkbox]")?.focus();
      return;
    }
    const { key } = list;
    const span = `${showDate(key.fr)} to ${showDate(key.to)}`;
    const yes = await confirmAction(
      action === "A"
        ? `Regularize ${selected.length} employee(s) for ${span}?`
        : `Delete the regularization of ${selected.length} employee(s) for ${span}?`,
      action === "A"
        ? "Each day becomes present (full day). Holidays, authorized leave, tours and other regularizations are left alone; this screen's earlier regularization of those days is redone."
        : "This screen's regularization of those days is removed with the attendance it made (punches are kept). This can't be undone.",
    );
    if (!yes) return;
    setBusy(action);
    try {
      const res = await processAttendanceRegularize({ ...key, emps: selected, action });
      ok(res, "Unable to process.");
      notifySuccess(res.message);
      load(key);
    } catch (error) {
      handleError(error, { context: "Attendance regularize", fallback: "Unable to process." });
    } finally {
      setBusy("");
    }
  };

  const pageTitle = entry?.screen.name || "Attendance Regularize";
  if (setup === null) return <SDLPageLoader />;
  const groupLabel = groups.find((g) => g.value === list?.key.group)?.label || list?.key.group;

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
            <div className="col-lg-2 col-md-6">
              <DateField label="From Date" required value={filters.fr} onChange={(v) => setFilter("fr", v)} error={errors.fr} />
            </div>
            <div className="col-lg-2 col-md-6">
              <DateField
                label="To Date"
                required
                value={filters.to}
                onChange={(v) => setFilter("to", v)}
                error={errors.to}
                minDate={filters.fr || undefined}
              />
            </div>
            <div className="col-lg-2 col-md-6">
              <SelectField
                label="Site Code"
                required
                value={filters.site}
                options={setup.sites}
                onChange={(v) => setFilter("site", v)}
                error={errors.site}
              />
            </div>
            <div className="col-lg-4 col-md-6">
              <SelectField
                label="Process Group"
                required
                value={filters.group}
                options={groups}
                onChange={(v) => setFilter("group", v)}
                error={errors.group}
                disabled={!filters.site}
                placeholder={filters.site ? "Please Select" : "Select the site first"}
              />
            </div>
            <div className="col-lg-2 col-md-12">
              <label className="form-label d-none d-lg-block">&nbsp;</label>
              <div className="epp-att-btns">
                <button type="submit" className="btn btn-primary" disabled={loading || setup.failed}>
                  {loading ? "Loading..." : "Get Data"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilters({ fr: setup.today || "", to: setup.today || "", site: "", group: "" });
                    setGroups([]);
                    setList(null);
                    setSelected([]);
                    setErrors({});
                  }}
                  disabled={loading || Boolean(busy)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>

          {list && (
            <div className="epp-reg-box" ref={listRef}>
              <div className="epp-day-nav">
                <div className="epp-day-title">
                  <span className="epp-day-date">
                    {showDate(list.key.fr)} – {showDate(list.key.to)}
                  </span>
                  <span className="epp-day-sep">·</span>
                  {list.key.site}
                  <span className="epp-day-sep">·</span>
                  {groupLabel}
                  <span className="epp-day-count">
                    {selected.length} of {list.employees.length} selected
                  </span>
                </div>
              </div>

              <div className="epp-day-wrap epp-reg-wrap">
                <table className="table epp-day-table">
                  <thead>
                    <tr>
                      <th className="ctr epp-reg-chk">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={all}
                          onChange={toggleAll}
                          disabled={!list.employees.length || Boolean(busy)}
                          aria-label="Select all"
                        />
                      </th>
                      <th className="ctr">No</th>
                      <th>Code</th>
                      <th>Name</th>
                      <th className="ctr">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && (
                      <tr>
                        <td colSpan={5} className="text-center text-muted py-4">
                          Loading...
                        </td>
                      </tr>
                    )}
                    {!loading && list.employees.length === 0 && (
                      <tr>
                        <td colSpan={5} className="text-center text-muted py-4">
                          No data found
                        </td>
                      </tr>
                    )}
                    {!loading &&
                      list.employees.map((e, i) => (
                        <tr
                          key={e.code}
                          className={selected.includes(e.code) ? "epp-reg-on" : ""}
                          onClick={(ev) => ev.target.type !== "checkbox" && !busy && toggle(e.code)}
                        >
                          <td className="ctr epp-reg-chk">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={selected.includes(e.code)}
                              onChange={() => toggle(e.code)}
                              disabled={Boolean(busy)}
                              aria-label={`Select ${e.code}`}
                            />
                          </td>
                          <td className="ctr text-muted">{i + 1}</td>
                          <td className="fw-semibold">{e.code}</td>
                          <td className={e.done ? "text-danger" : ""}>{e.name}</td>
                          <td className="ctr">
                            {e.done ? (
                              <span className="epp-day-status" style={{ backgroundColor: "#FFDB99" }}>
                                Regularized
                              </span>
                            ) : (
                              <span className="epp-day-nil">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <FieldError error={errors.emps} />

              {list.employees.length > 0 && (
                <div className="epp-reg-actions">
                  <button type="button" className="btn btn-primary" onClick={() => handleProcess("A")} disabled={Boolean(busy) || loading}>
                    {busy === "A" ? "Processing..." : "Process"}
                  </button>
                  <button type="button" className="btn btn-danger" onClick={() => handleProcess("D")} disabled={Boolean(busy) || loading}>
                    {busy === "D" ? "Deleting..." : "Delete"}
                  </button>
                </div>
              )}
              <div className="epp-att-note mt-2">
                &quot;Regularized&quot;: the employee already has this screen&apos;s regularization on a day of the range; Process
                redoes it.
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAttendanceRegularize;
