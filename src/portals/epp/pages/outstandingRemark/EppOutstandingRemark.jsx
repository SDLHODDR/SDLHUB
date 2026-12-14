import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import ResetButton from "../../../../shared/components/buttons/ResetButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import {
  getOutstandingRemark,
  getOutstandingRemarkLog,
  saveOutstandingRemark,
} from "../../services/eppOutstandingRemarkService";
import { DateField, SelectField } from "../attendance/AttendanceFields";
import { addDays, fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppOutstandingRemark.css";

/*
 * EPP > Admin > Transaction > Outstanding Remarks (old outstanding_remark.php). Choose the
 * dates (and a manager, unless you have customers of your own) and Get Data: each customer
 * with an outstanding, by manager and customer type, split into what was due on or before
 * the cut-off ("overdue") and what fell due after it up to the As On date; enter a remark per
 * customer and Save. The log icon shows a customer's earlier remarks.
 * No dates are fixed in the code: defaults are the day before the EPP year starts and today.
 */

const REMARK_MAX = 1000;
const byteLength = (text) => new TextEncoder().encode(text || "").length;
const money = (n) => Math.round(Number(n) || 0).toLocaleString("en-IN");

const EppOutstandingRemark = ({ entry }) => {
  const [meta, setMeta] = useState(null); // { defaults, managers, ownOnly, manager } | { failed }
  const [asOn, setAsOn] = useState("");
  const [cutoff, setCutoff] = useState("");
  const [manager, setManager] = useState("");
  const [list, setList] = useState(null); // { asOn, cutoff, manager, rows } shown
  const [remarks, setRemarks] = useState({}); // custCode -> text being edited
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [log, setLog] = useState(null); // { custCode, custName, rows, loading }
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getOutstandingRemark()
      .then((res) => {
        if (!active) return;
        const d = ok(res, "Unable to load the page.");
        setMeta(d);
        setAsOn(d.defaults.asOn);
        setCutoff(d.defaults.cutoff);
        setManager(d.manager || "");
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Outstanding Remarks", fallback: "Unable to load the page." });
        setMeta({ failed: true, managers: [], defaults: {} });
      });
    return () => {
      active = false;
    };
  }, []);

  const original = useMemo(() => {
    const map = {};
    (list?.rows || []).forEach((r) => {
      map[r.custCode] = r.remark || "";
    });
    return map;
  }, [list]);

  const changed = useMemo(
    () => Object.keys(remarks).filter((code) => (remarks[code] || "").trim() !== (original[code] || "").trim()),
    [remarks, original]
  );

  const showList = (d) => {
    setList(d);
    const map = {};
    d.rows.forEach((r) => {
      map[r.custCode] = r.remark || "";
    });
    setRemarks(map);
  };

  const getData = async () => {
    const next = {};
    if (!cutoff) next.cutoff = "Please enter the overdue cut-off date.";
    if (!asOn) next.asOn = "Please enter the As On date.";
    else if (cutoff && cutoff >= asOn) next.cutoff = "The cut-off must be before the As On date.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    if (changed.length && !(await confirmAction("Discard unsaved remarks?", `${changed.length} remark(s) are not saved yet.`)))
      return;
    const mine = ++seq.current;
    setLoading(true);
    setSearch("");
    try {
      const d = ok(await getOutstandingRemark({ load: 1, asOn, cutoff, manager }), "Unable to load the outstanding.");
      if (mine === seq.current) showList(d);
    } catch (error) {
      if (mine !== seq.current) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "Outstanding Remarks", fallback: "Unable to load the outstanding." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const reset = async () => {
    if (changed.length && !(await confirmAction("Discard unsaved remarks?", `${changed.length} remark(s) are not saved yet.`)))
      return;
    seq.current += 1;
    setAsOn(meta.defaults.asOn);
    setCutoff(meta.defaults.cutoff);
    setManager(meta.manager || "");
    setList(null);
    setRemarks({});
    setErrors({});
    setSearch("");
    setLoading(false);
  };

  const save = async () => {
    const tooLong = changed.find((code) => byteLength(remarks[code]) > REMARK_MAX);
    if (tooLong) {
      setErrors({ [`remark_${tooLong}`]: `At most ${REMARK_MAX} characters.` });
      focusFirstInvalid(boxRef.current);
      return;
    }
    setSaving(true);
    try {
      const payload = {};
      changed.forEach((code) => {
        payload[code] = (remarks[code] || "").trim();
      });
      const res = await saveOutstandingRemark(list.asOn, list.cutoff, list.manager, payload);
      const d = ok(res, "Unable to save the remarks.");
      notifySuccess(res.message);
      setErrors({});
      showList({ ...list, ...d });
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "Outstanding Remarks", fallback: "Unable to save the remarks." });
    } finally {
      setSaving(false);
    }
  };

  const openLog = async (r) => {
    setLog({ custCode: r.custCode, custName: r.custName, rows: [], loading: true });
    try {
      const d = ok(await getOutstandingRemarkLog(r.custCode), "Unable to load the remarks history.");
      setLog({ ...d, loading: false });
    } catch (error) {
      handleError(error, { context: "Remarks history", fallback: "Unable to load the remarks history." });
      setLog(null);
    }
  };

  /* ---------- the list, grouped: manager > customer type > customers ---------- */
  const q = search.trim().toLowerCase();
  const groups = useMemo(() => {
    const out = [];
    (list?.rows || []).forEach((r) => {
      if (q && ![r.custCode, r.custName, r.city].some((v) => String(v || "").toLowerCase().includes(q))) return;
      let m = out[out.length - 1];
      if (!m || m.code !== r.mgrCode) {
        m = { code: r.mgrCode, name: r.mgrName, types: [], over: 0, cur: 0 };
        out.push(m);
      }
      let t = m.types[m.types.length - 1];
      if (!t || t.code !== r.custType) {
        t = { code: r.custType, name: r.typeName, rows: [], over: 0, cur: 0 };
        m.types.push(t);
      }
      t.rows.push(r);
      t.over += r.overdue;
      t.cur += r.current;
      m.over += r.overdue;
      m.cur += r.current;
    });
    return out;
  }, [list, q]);
  const grand = groups.reduce((a, m) => ({ over: a.over + m.over, cur: a.cur + m.cur }), { over: 0, cur: 0 });
  const shownCount = groups.reduce((n, m) => n + m.types.reduce((k, t) => k + t.rows.length, 0), 0);

  const pageTitle = entry?.screen.name || "Outstanding Remarks";
  if (meta === null) return <SDLPageLoader />;

  const managerOptions = [{ value: "", label: "All managers" }, ...meta.managers];
  const busy = loading || saving || meta.failed;
  const overHead = list ? `Due up to ${showDate(list.cutoff)}` : "Overdue";
  const curHead = list ? `${showDate(addDays(list.cutoff, 1))} – ${showDate(list.asOn)}` : "Current";
  let n = 0;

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
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body" ref={boxRef}>
          <div className="row g-3 align-items-end">
            <div className="col-xl-2 col-md-4">
              <DateField
                label="Overdue up to"
                required
                value={cutoff}
                onChange={(v) => {
                  setCutoff(v);
                  setErrors((p) => ({ ...p, cutoff: "" }));
                }}
                maxDate={asOn || undefined}
                error={errors.cutoff}
                disabled={busy}
              />
            </div>
            <div className="col-xl-2 col-md-4">
              <DateField
                label="As On"
                required
                value={asOn}
                onChange={(v) => {
                  setAsOn(v);
                  setErrors((p) => ({ ...p, asOn: "" }));
                }}
                maxDate={meta.defaults.asOn}
                error={errors.asOn}
                disabled={busy}
              />
            </div>
            <div className="col-xl-4 col-md-4">
              <SelectField
                label="Manager"
                value={manager}
                options={managerOptions}
                onChange={setManager}
                error={errors.manager}
                disabled={busy || meta.ownOnly}
                placeholder="All managers"
              />
            </div>
            <div className="col-xl-4 d-flex gap-2 justify-content-xl-end">
              <button type="button" className="btn btn-primary" onClick={getData} disabled={busy}>
                {loading ? (
                  <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
                ) : (
                  <i className="ti ti-search me-1" aria-hidden="true" />
                )}
                Get Data
              </button>
              <ResetButton onClick={reset} disabled={saving || meta.failed} />
            </div>
          </div>
          {meta.ownOnly && <div className="epp-osr-note">You see the customers assigned to you.</div>}

          {list && (
            <>
              <div className="epp-osr-bar">
                <div>
                  <b>{list.rows.length}</b> customer(s) with an outstanding
                  {q && ` · ${shownCount} match the search`}
                  {changed.length > 0 && <span className="epp-osr-dirty"> · {changed.length} remark(s) not saved</span>}
                </div>
                <div className="epp-osr-search">
                  <SDLSearch value={search} onChange={setSearch} placeholder="Search customer, code, city..." className="mb-0" />
                </div>
              </div>

              <div className="epp-osr-wrap">
                <table className="table table-bordered epp-osr-table mb-0">
                  <thead>
                    <tr>
                      <th style={{ width: "3%" }}>#</th>
                      <th style={{ width: "8%" }}>Code</th>
                      <th style={{ width: "20%" }}>Customer Name</th>
                      <th style={{ width: "10%" }}>City</th>
                      <th style={{ width: "10%" }} className="text-end">{overHead}</th>
                      <th style={{ width: "12%" }} className="text-end">{curHead}</th>
                      <th style={{ width: "9%" }} className="text-end">Total</th>
                      <th>Remark</th>
                      <th style={{ width: "4%" }} className="text-center">Log</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.length === 0 && (
                      <tr>
                        <td colSpan={9} className="text-center text-muted py-3">
                          {list.rows.length ? "No customer matches the search." : "Data not found."}
                        </td>
                      </tr>
                    )}
                    {groups.map((m) => (
                      <Fragment key={m.code}>
                        <tr className="epp-osr-mgr">
                          <td colSpan={4}>
                            {m.code} - {m.name}
                          </td>
                          <td className="text-end">{money(m.over)}</td>
                          <td className="text-end">{money(m.cur)}</td>
                          <td className="text-end">{money(m.over + m.cur)}</td>
                          <td colSpan={2} />
                        </tr>
                        {m.types.map((t) => (
                          <Fragment key={`${m.code}|${t.code}`}>
                            <tr className="epp-osr-type">
                              <td colSpan={4}>{t.name}</td>
                              <td className="text-end">{money(t.over)}</td>
                              <td className="text-end">{money(t.cur)}</td>
                              <td className="text-end">{money(t.over + t.cur)}</td>
                              <td colSpan={2} />
                            </tr>
                            {t.rows.map((r) => {
                              n += 1;
                              const err = errors[`remark_${r.custCode}`];
                              const dirty = (remarks[r.custCode] || "").trim() !== (original[r.custCode] || "").trim();
                              return (
                                <tr key={`${m.code}|${r.custCode}`}>
                                  <td className="text-center text-muted">{n}</td>
                                  <td className="text-center">{r.custCode}</td>
                                  <td className="fw-semibold">{r.custName}</td>
                                  <td>{r.city}</td>
                                  <td className="text-end">{money(r.overdue)}</td>
                                  <td className="text-end">{money(r.current)}</td>
                                  <td className="text-end fw-bold">{money(r.overdue + r.current)}</td>
                                  <td>
                                    <textarea
                                      className={`form-control epp-osr-remark${dirty ? " is-dirty" : ""}${err ? " is-invalid" : ""}`}
                                      rows={1}
                                      value={remarks[r.custCode] ?? ""}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        setRemarks((p) => ({ ...p, [r.custCode]: v }));
                                        if (err) setErrors((p) => ({ ...p, [`remark_${r.custCode}`]: "" }));
                                      }}
                                      disabled={saving}
                                      aria-label={`Remark for ${r.custName}`}
                                    />
                                    {err && <div className="invalid-feedback d-block">{err}</div>}
                                  </td>
                                  <td className="text-center">
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-outline-primary sdl-icon-btn"
                                      title="Earlier remarks"
                                      aria-label={`Earlier remarks of ${r.custName}`}
                                      onClick={() => openLog(r)}
                                    >
                                      <i className="ti ti-history" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </Fragment>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                  {groups.length > 0 && (
                    <tfoot>
                      <tr className="epp-osr-total">
                        <td colSpan={4} className="text-end">
                          Total
                        </td>
                        <td className="text-end">{money(grand.over)}</td>
                        <td className="text-end">{money(grand.cur)}</td>
                        <td className="text-end">{money(grand.over + grand.cur)}</td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {list.rows.length > 0 && (
                <div className="epp-osr-btns">
                  <SaveButton onClick={save} isSubmitting={saving} disabled={loading || !changed.length}>
                    Save
                  </SaveButton>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {log && (
        <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h4 className="modal-title">
                  Remarks history · {log.custCode} - {log.custName}
                </h4>
                <button type="button" className="btn-close custom-btn-close p-0" onClick={() => setLog(null)} aria-label="Close">
                  <i className="ti ti-x" />
                </button>
              </div>
              <div className="modal-body">
                <SDLDataTable
                  data={log.rows}
                  loading={log.loading}
                  rows={10}
                  paginator={log.rows.length > 10}
                  emptyMessage={log.loading ? " " : "No remarks yet."}
                  columns={[
                    { field: "remDate", header: "Remark Date", style: { width: "16%" }, body: (r) => showDate(r.remDate) },
                    { field: "balDate", header: "Balance Date", style: { width: "16%" }, body: (r) => showDate(r.balDate) },
                    { field: "empName", header: "Remark By", style: { width: "18%" }, body: (r) => r.empName || r.empCode },
                    { field: "amount", header: "Amount", style: { width: "14%" }, className: "text-end", body: (r) => money(r.amount) },
                    { field: "remark", header: "Remarks", body: (r) => <span className="epp-osr-logtext">{r.remark}</span> },
                  ]}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default EppOutstandingRemark;
