import { Fragment, useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { getNewYearLeaves, processNewYearLeaves } from "../../services/eppAttendanceService";
import { FieldError, SelectField } from "./AttendanceFields";
import { fieldErrors, showDate } from "./attendanceUtils";
import EppPageHeader from "../../components/common/EppPageHeader";
import TickBox from "../../components/common/EppTickBox";
import "./eppAttendance.css";
import "../../components/common/eppGetData.css";

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const show = (v) => String(Math.round(v * 10) / 10);
const NUM_RE = /^\d{0,4}(\.\d?)?$/;

/**
 * A leave's year figures, as the old page (and the server) work them out:
 * accumulate = previous + new (accumulating leave) or new; max encash = accumulate - min
 * encash balance (encashable leave); available = accumulate - encash, capped at the
 * accumulation limit, the rest lapses.
 */
const calc = (lv, prev, nw, enc) => {
  const accum = lv.accumulate === "Y" ? prev + nw : nw;
  const maxEnc = lv.encashable === "Y" && accum - lv.minEncash > 0 ? accum - lv.minEncash : 0;
  const left = accum - enc;
  if (lv.maxAccum > 0 && left > lv.maxAccum) return { accum, maxEnc, avail: lv.maxAccum, laps: left - lv.maxAccum };
  return { accum, maxEnc, avail: left, laps: 0 };
};

/*
 * EPP > Admin > Attendance > New Year Leaves (old new_year_leaves.php).
 * Pick the year, site, process group and (optionally) department, then Get Data: each active employee's company leaves
 * with the previous year's balance. New leaves (the company's yearly days) and encash days can
 * be changed; accumulate, max encashable, laps and available leaves follow. Process opens the
 * year's balances (01-Jan .. 31-Dec) of the chosen employees; encashed days are paid through
 * the month's ITDR. Leaves that already have the year's balance show only their available days.
 */
const EppNewYearLeaves = ({ entry }) => {
  const [setup, setSetup] = useState(null); // {years, year, sites}
  const [filters, setFilters] = useState({ year: "", site: "", group: "", dept: "" });
  const [groups, setGroups] = useState([]);
  const [depts, setDepts] = useState([]); // of the site + group; none picked = all
  const [errors, setErrors] = useState({});
  const [grid, setGrid] = useState(null); // {key, leaves, employees}
  const [values, setValues] = useState({}); // {emp: {code: {newLeaves, encash}}}
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const gridRef = useRef(null);

  useEffect(() => {
    let active = true;
    getNewYearLeaves()
      .then((res) => {
        const data = ok(res, "Unable to load the page.");
        if (!active) return;
        setSetup(data);
        setFilters((prev) => ({ ...prev, year: data.year }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load new year leaves", fallback: "Unable to load the page." });
        setSetup({ years: [], sites: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const loadGroups = async (site) => {
    setGroups([]);
    if (!site) return;
    try {
      setGroups(ok(await getNewYearLeaves({ groups: 1, site }), "Unable to load the groups.").groups);
    } catch (error) {
      handleError(error, { context: "Load groups", fallback: "Unable to load the groups." });
    }
  };

  const loadDepts = async (site, group) => {
    setDepts([]);
    if (!site || !group) return;
    try {
      setDepts(ok(await getNewYearLeaves({ depts: 1, site, group }), "Unable to load the departments.").depts);
    } catch (error) {
      handleError(error, { context: "Load departments", fallback: "Unable to load the departments." });
    }
  };

  const setFilter = (name, value) => {
    const next = { ...filters, [name]: value };
    if (name === "site") next.group = "";
    if (name === "site" || name === "group") next.dept = "";
    setFilters(next);
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (name === "site") {
      loadGroups(value);
      setDepts([]);
    }
    if (name === "group") loadDepts(next.site, value);
  };

  const load = async (key) => {
    setLoading(true);
    try {
      const data = ok(await getNewYearLeaves(key), "Unable to load the leaves.");
      const vals = {};
      data.employees.forEach((e) => {
        vals[e.code] = {};
        e.rows.forEach((r) => {
          vals[e.code][r.code] = { newLeaves: r.newLeaves, encash: "" };
        });
      });
      setGrid({ key, leaves: data.leaves, employees: data.employees });
      setValues(vals);
      setSelected([]);
      setErrors({});
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else handleError(error, { context: "Load new year leaves", fallback: "Unable to load the leaves." });
    } finally {
      setLoading(false);
    }
  };

  const handleGet = () => {
    const next = {};
    if (!filters.year) next.year = "Please select the year.";
    if (!filters.site) next.site = "Please select the site.";
    if (!filters.group) next.group = "Please select the process group.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    load({ ...filters });
  };

  const leaves = {};
  (grid?.leaves || []).forEach((lv) => {
    leaves[lv.code] = lv;
  });

  // Figures of a row with the entered values.
  const figures = (emp, row) => {
    const v = values[emp]?.[row.code] || {};
    const lv = leaves[row.code];
    const base = calc(lv, num(row.prev), num(v.newLeaves), 0);
    const enc = num(v.encash);
    return { ...calc(lv, num(row.prev), num(v.newLeaves), Math.min(enc, base.maxEnc)), maxEnc: base.maxEnc, over: enc > base.maxEnc };
  };

  const setValue = (emp, code, name, value) => {
    if (!NUM_RE.test(value)) return;
    setValues((prev) => ({ ...prev, [emp]: { ...prev[emp], [code]: { ...prev[emp][code], [name]: value, ...(name === "newLeaves" ? { encash: "" } : {}) } } }));
    setErrors((prev) => ({ ...prev, [`${emp}.${code}.${name}`]: "", [`${emp}.${code}.encash`]: "" }));
  };

  const open = grid ? grid.employees.filter((e) => !e.done) : [];
  const all = open.length > 0 && selected.length === open.length;
  const toggle = (code) => {
    setSelected((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
    setErrors((prev) => ({ ...prev, emps: "" }));
  };

  const handleProcess = async () => {
    if (saving || !grid) return;
    const next = {};
    if (!selected.length) next.emps = "Please select at least one employee.";
    grid.employees
      .filter((e) => selected.includes(e.code))
      .forEach((e) =>
        e.rows
          .filter((r) => !r.done)
          .forEach((r) => {
            const f = figures(e.code, r);
            if (f.over) next[`${e.code}.${r.code}.encash`] = `At most ${show(f.maxEnc)} day(s) can be encashed.`;
          }),
      );
    setErrors(next);
    if (Object.keys(next).length) {
      if (next.emps) gridRef.current?.querySelector("input[type=checkbox]")?.focus();
      else focusFirstInvalid(gridRef.current);
      return;
    }
    const yes = await confirmAction(
      `Open the ${grid.key.year} leave balances of ${selected.length} employee(s)?`,
      "A balance (01-Jan to 31-Dec) is added for each leave with available days; encashed days are added to the current month's ITDR.",
    );
    if (!yes) return;
    setSaving(true);
    try {
      const payload = {};
      selected.forEach((emp) => {
        payload[emp] = values[emp];
      });
      const res = await processNewYearLeaves({ ...grid.key, emps: selected, values: payload });
      ok(res, "Unable to process.");
      notifySuccess(res.message);
      load(grid.key);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(gridRef.current);
      } else handleError(error, { context: "New year leaves", fallback: "Unable to process." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "New Year Leaves";
  if (setup === null) return <SDLPageLoader />;
  const groupLabel = groups.find((g) => g.value === grid?.key.group)?.label || grid?.key.group;
  const COLS = 12;

  const cell = (v) => (v === "" || v === undefined ? <span className="epp-day-nil">-</span> : v);

  return (
    <>
      <EppPageHeader title={pageTitle} />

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
                label="Year"
                required
                value={filters.year}
                options={setup.years}
                onChange={(v) => setFilter("year", v)}
                error={errors.year}
              />
            </div>
            <div className="col-lg-2 col-md-4">
              <SelectField
                label="Site Code"
                required
                value={filters.site}
                options={setup.sites}
                onChange={(v) => setFilter("site", v)}
                error={errors.site}
              />
            </div>
            <div className="col-lg-3 col-md-4">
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
            <div className="col-lg-2 col-md-6">
              <SelectField
                label="Department"
                value={filters.dept}
                options={depts}
                onChange={(v) => setFilter("dept", v)}
                error={errors.dept}
                disabled={!filters.group}
                clearable
                placeholder={filters.group ? "All departments" : "Select the group first"}
              />
            </div>
            <div className="col-lg-3 col-md-6">
              <label className="form-label d-none d-md-block">&nbsp;</label>
              <div className="epp-att-btns">
                <button type="submit" className="btn btn-primary epp-get-btn" disabled={loading || setup.failed}>
                  {loading ? "Loading..." : "Get Data"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilters({ year: setup.year || "", site: "", group: "", dept: "" });
                    setGroups([]);
                    setDepts([]);
                    setGrid(null);
                    setSelected([]);
                    setErrors({});
                  }}
                  disabled={loading || saving}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>

          {grid && (
            <div ref={gridRef}>
              <div className="epp-day-nav">
                <div className="epp-day-title">
                  <span className="epp-day-date">{grid.key.year}</span>
                  <span className="epp-day-sep">·</span>
                  {grid.key.site}
                  <span className="epp-day-sep">·</span>
                  {groupLabel}
                  {grid.key.dept && (
                    <>
                      <span className="epp-day-sep">·</span>
                      {depts.find((d) => d.value === grid.key.dept)?.label || grid.key.dept}
                    </>
                  )}
                  <span className="epp-day-count">
                    {selected.length} of {open.length} selected
                  </span>
                </div>
              </div>

              <div className="epp-day-wrap epp-ny-wrap">
                <table className="table epp-day-table epp-ny-table">
                  <colgroup>
                    {[5, 6, 18, 6, 8, 9, 8, 8, 8, 9, 6, 9].map((w, i) => (
                      <col key={i} style={{ width: `${w}%` }} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="ctr epp-reg-chk">
                        <TickBox
                          checked={all}
                          onChange={() => {
                            setSelected(all ? [] : open.map((e) => e.code));
                            setErrors((prev) => ({ ...prev, emps: "" }));
                          }}
                          disabled={!open.length || saving}
                          label="Select all"
                        />
                      </th>
                      <th>Code</th>
                      <th>Employee Name</th>
                      <th className="ctr">Leave Type</th>
                      <th className="ctr">Previous Balance</th>
                      <th className="ctr">New Leaves</th>
                      <th className="ctr">Accumulate</th>
                      <th className="ctr">Min Encash Balance</th>
                      <th className="ctr">Max Encashable</th>
                      <th className="ctr">Encash Day</th>
                      <th className="ctr">Laps</th>
                      <th className="ctr">Available Leaves</th>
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
                    {!loading && grid.employees.length === 0 && (
                      <tr>
                        <td colSpan={COLS} className="text-center text-muted py-4">
                          No record found
                        </td>
                      </tr>
                    )}
                    {!loading &&
                      grid.employees.map((e) => {
                        const span = e.rows.length || 1;
                        const on = selected.includes(e.code);
                        return (
                          <Fragment key={e.code}>
                            {e.rows.map((r, i) => {
                              const f = r.done ? null : figures(e.code, r);
                              const v = values[e.code]?.[r.code] || {};
                              const nKey = `${e.code}.${r.code}.newLeaves`;
                              const eKey = `${e.code}.${r.code}.encash`;
                              return (
                                <tr key={r.code} className={`${i === 0 ? "epp-ny-first" : ""}${on ? " epp-reg-on" : ""}`}>
                                  {i === 0 && (
                                    <>
                                      <td rowSpan={span} className="ctr epp-reg-chk">
                                        {e.done ? (
                                          <span className="epp-day-status" style={{ backgroundColor: "#d1f2dd", color: "#146c43" }}>
                                            Done
                                          </span>
                                        ) : (
                                          <TickBox
                                            checked={on}
                                            onChange={() => toggle(e.code)}
                                            disabled={saving}
                                            label={`Select ${e.code}`}
                                          />
                                        )}
                                      </td>
                                      <td rowSpan={span} className="fw-semibold">
                                        {e.code}
                                      </td>
                                      <td rowSpan={span} className="epp-ny-emp">
                                        <div className="fw-semibold">{e.name}</div>
                                        <div className="epp-ny-meta">Basic: {e.basic || "-"}</div>
                                        <div className="epp-ny-meta">DOJ: {e.doj ? showDate(e.doj) : "-"}</div>
                                        <div className="epp-ny-meta">Last yr attd: {e.lastYearDays || "-"}</div>
                                      </td>
                                    </>
                                  )}
                                  <td className="ctr fw-semibold">{r.code}</td>
                                  <td className="ctr">{cell(r.prev)}</td>
                                  {r.done ? (
                                    <>
                                      <td colSpan={6} className="ctr text-muted fst-italic">
                                        Already opened
                                      </td>
                                      <td className="ctr fw-semibold">{cell(r.avail)}</td>
                                    </>
                                  ) : (
                                    <>
                                      <td className="ctr">
                                        <input
                                          className={`form-control form-control-sm epp-ny-input${errors[nKey] ? " is-invalid" : ""}`}
                                          inputMode="decimal"
                                          value={v.newLeaves ?? ""}
                                          onChange={(ev) => setValue(e.code, r.code, "newLeaves", ev.target.value)}
                                          disabled={saving}
                                          aria-label={`${e.code} ${r.code} new leaves`}
                                        />
                                        <FieldError error={errors[nKey]} />
                                      </td>
                                      <td className="ctr">{show(f.accum)}</td>
                                      <td className="ctr">{cell(r.minEncash)}</td>
                                      <td className="ctr">{show(f.maxEnc)}</td>
                                      <td className="ctr">
                                        <input
                                          className={`form-control form-control-sm epp-ny-input${errors[eKey] || f.over ? " is-invalid" : ""}`}
                                          inputMode="decimal"
                                          value={v.encash ?? ""}
                                          onChange={(ev) => setValue(e.code, r.code, "encash", ev.target.value)}
                                          disabled={saving || !r.encashable}
                                          placeholder={r.encashable ? "" : "-"}
                                          aria-label={`${e.code} ${r.code} encash days`}
                                        />
                                        <FieldError error={errors[eKey] || (f.over ? `Max ${show(f.maxEnc)}` : "")} />
                                      </td>
                                      <td className="ctr">{f.laps > 0 ? <span className="epp-day-long">{show(f.laps)}</span> : cell("")}</td>
                                      <td className="ctr fw-semibold">{show(f.avail)}</td>
                                    </>
                                  )}
                                </tr>
                              );
                            })}
                          </Fragment>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              <FieldError error={errors.emps} />

              {open.length > 0 && (
                <div className="epp-reg-actions">
                  <button type="button" className="btn btn-success" onClick={handleProcess} disabled={saving || loading}>
                    {saving ? "Processing..." : "Process"}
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

export default EppNewYearLeaves;
