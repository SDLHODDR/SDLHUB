import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { isoToDate, toISODate } from "../../../../shared/utils/formatUtils";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getIncrementProjection, saveIncrementProjection } from "../../services/eppAppraisalService";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const keyOf = (g) => `${g.site}_${g.group}`;
const amountOnly = (v) => v.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");

/*
 * EPP > Admin > Transaction > Annual Appraisal (old increment_projection.php). One panel per
 * site / payroll group you handle; opening it lists the employees with their CTC (lakhs a
 * year) and monthly increment of the last three years. The HOD enters the recommended
 * increment with its date and remark, the MD his figure: Save keeps it open, Authorize locks
 * it. Other users see the figures only.
 */
const EppIncrementProjection = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { year, role, labels, groups } | { failed }
  const [open, setOpen] = useState("");
  const [rows, setRows] = useState({}); // key -> rows
  const [edits, setEdits] = useState({}); // key -> { emp: { amount, date, remark } }
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState("");
  const [saving, setSaving] = useState("");
  const bodyRef = useRef(null);

  useEffect(() => {
    let active = true;
    getIncrementProjection()
      .then((res) => active && setSetup(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Annual Appraisal", fallback: "Unable to load the page." });
        setSetup({ failed: true, groups: [], labels: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const showRows = (key, list) => {
    setRows((p) => ({ ...p, [key]: list }));
    setEdits((p) => ({
      ...p,
      [key]: Object.fromEntries(list.map((r) => [r.emp, { amount: setup?.role === "md" ? r.md.amount : r.hod.amount, date: r.hod.date, remark: r.hod.remark }])),
    }));
    setErrors({});
  };

  const toggle = async (g) => {
    const key = keyOf(g);
    if (open === key) {
      setOpen("");
      return;
    }
    setOpen(key);
    setErrors({});
    if (rows[key]) return;
    setLoading(key);
    try {
      const data = ok(await getIncrementProjection(g.site, g.group), "Unable to load the employees.");
      showRows(key, data.rows || []);
    } catch (error) {
      handleError(error, { context: "Annual Appraisal", fallback: "Unable to load the employees." });
    } finally {
      setLoading("");
    }
  };

  const edit = (key, emp, field) => (value) => {
    setEdits((p) => ({ ...p, [key]: { ...p[key], [emp]: { ...p[key][emp], [field]: value } } }));
    setErrors((p) => ({ ...p, [`${field}_${emp}`]: "" }));
  };

  const handleSave = async (g, submit) => {
    const key = keyOf(g);
    const role = setup.role;
    const list = rows[key] || [];
    const mine = edits[key] || {};
    const e = {};
    if (role === "hod") {
      list.forEach((r) => {
        const v = mine[r.emp] || {};
        if (r.hod.locked || !v.amount) return;
        if (!r.hod.dateLocked && !v.date) e[`date_${r.emp}`] = "Please enter the increment date.";
      });
    }
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(bodyRef.current);
      return;
    }
    const where = `Site : ${g.site} and Process Group : ${g.group}`;
    const yes = submit
      ? await confirmAction("Are you sure?", `You really want to submit the details from ${where}. Once submitted you can't change the same again.`)
      : await confirmAction("Are you sure?", `You want to save the details from ${where}.`);
    if (!yes) return;
    setSaving(submit ? "submit" : "save");
    try {
      const payload = list.map((r) => ({ emp: r.emp, ...(mine[r.emp] || {}) }));
      const res = await saveIncrementProjection(g.site, g.group, submit, payload);
      const data = ok(res, "Unable to save.");
      notifySuccess(res.message);
      showRows(key, data.rows || []);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        setTimeout(() => focusFirstInvalid(bodyRef.current));
      } else handleError(error, { context: "Annual Appraisal", fallback: "Unable to save." });
    } finally {
      setSaving("");
    }
  };

  const pageTitle = entry?.screen.name || "Annual Appraisal";
  if (setup === null) return <SDLPageLoader />;

  const role = setup.role || "view";
  const labels = setup.labels || [];

  const table = (g) => {
    const key = keyOf(g);
    const list = rows[key];
    if (!list) return <div className="text-center text-muted py-3">{loading === key ? "Loading..." : ""}</div>;
    const mine = edits[key] || {};
    const canEditAny = role === "hod" ? list.some((r) => !r.hod.locked) : role === "md" ? list.some((r) => r.md.flag !== "2") : false;
    return (
      <div ref={bodyRef}>
        <div className="epp-atr-scroll">
          <table className="epp-atr-grid" style={{ minWidth: role === "view" ? 900 : 1250 }}>
            <thead>
              <tr>
                <th>Name</th>
                <th>DOJ</th>
                <th>DOC</th>
                {labels.map((l) => (
                  <th key={`c${l}`} className="num">
                    CTC {l}
                  </th>
                ))}
                {labels.map((l) => (
                  <th key={`i${l}`} className="num">
                    Incr {l}
                  </th>
                ))}
                {role === "hod" && (
                  <>
                    <th style={{ width: 150 }}>Date</th>
                    <th style={{ width: 220 }}>Remark</th>
                    <th style={{ width: 120 }}>HOD</th>
                  </>
                )}
                {role === "md" && (
                  <>
                    <th style={{ width: 120 }}>HOD</th>
                    <th style={{ width: 120 }}>MD</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const v = mine[r.emp] || {};
                return (
                  <tr key={r.emp}>
                    <td>
                      {r.name} <span className="text-muted">({r.emp})</span>
                    </td>
                    <td className="text-nowrap">{showDate(r.doj)}</td>
                    <td className="text-nowrap">{showDate(r.doc)}</td>
                    {r.ctc.map((c, i) => (
                      <td key={`c${i}`} className="num">
                        {c.toFixed(2)}
                      </td>
                    ))}
                    {r.incr.map((c, i) => (
                      <td key={`i${i}`} className="num">
                        {c}
                      </td>
                    ))}
                    {role === "hod" && (
                      <>
                        <td>
                          {r.hod.dateLocked || r.hod.locked ? (
                            <span className="text-nowrap">{showDate(r.hod.date)}</span>
                          ) : (
                            <>
                              <SDLCalendar
                                value={isoToDate(v.date)}
                                onChange={(d) => edit(key, r.emp, "date")(d ? toISODate(d) : "")}
                                allowAllDates
                                showHolidays={false}
                                disabled={Boolean(saving)}
                                inputClassName={errors[`date_${r.emp}`] ? "is-invalid" : ""}
                              />
                              {errors[`date_${r.emp}`] && <div className="invalid-feedback d-block">{errors[`date_${r.emp}`]}</div>}
                            </>
                          )}
                        </td>
                        <td>
                          <input
                            type="text"
                            className="form-control"
                            value={v.remark ?? ""}
                            onChange={(ev) => edit(key, r.emp, "remark")(ev.target.value)}
                            readOnly={r.hod.locked}
                            disabled={Boolean(saving)}
                            maxLength={3000}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            inputMode="decimal"
                            className={`form-control text-end${errors[`amount_${r.emp}`] ? " is-invalid" : ""}`}
                            value={v.amount ?? ""}
                            onChange={(ev) => edit(key, r.emp, "amount")(amountOnly(ev.target.value))}
                            readOnly={r.hod.locked}
                            disabled={Boolean(saving)}
                            maxLength={13}
                          />
                          {errors[`amount_${r.emp}`] && <div className="invalid-feedback d-block">{errors[`amount_${r.emp}`]}</div>}
                        </td>
                      </>
                    )}
                    {role === "md" && (
                      <>
                        <td className="num">{r.hod.amount}</td>
                        <td>
                          <input
                            type="text"
                            inputMode="decimal"
                            className={`form-control text-end${errors[`amount_${r.emp}`] ? " is-invalid" : ""}`}
                            value={v.amount ?? ""}
                            onChange={(ev) => edit(key, r.emp, "amount")(amountOnly(ev.target.value))}
                            readOnly={r.md.locked}
                            disabled={Boolean(saving)}
                            maxLength={13}
                          />
                          {errors[`amount_${r.emp}`] && <div className="invalid-feedback d-block">{errors[`amount_${r.emp}`]}</div>}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
              {list.length === 0 && (
                <tr>
                  <td colSpan={role === "hod" ? 12 : role === "md" ? 11 : 9} className="text-center text-muted">
                    No employees found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {role !== "view" && list.length > 0 && canEditAny && (
          <div className="epp-atr-btns justify-content-end">
            <SaveButton onClick={() => handleSave(g, false)} isSubmitting={saving === "save"} disabled={Boolean(saving)} />
            <SaveButton className="btn-success" onClick={() => handleSave(g, true)} isSubmitting={saving === "submit"} disabled={Boolean(saving)}>
              Authorize
            </SaveButton>
          </div>
        )}
      </div>
    );
  };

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
        <div className="card-body">
          <div className="epp-atr-toolbar">
            <h5 className="epp-atr-title">
              Site / Process Group
              <span className="epp-atr-count">{setup.groups.length}</span>
            </h5>
            {setup.year && <span className="text-muted">Accounting year {setup.year}{role !== "view" ? ` · you enter the ${role.toUpperCase()} figures` : ""}</span>}
          </div>

          {setup.groups.map((g) => {
            const key = keyOf(g);
            return (
              <div key={key} className={`epp-atr-acc${open === key ? " open" : ""}`}>
                <button type="button" onClick={() => toggle(g)} disabled={Boolean(saving)}>
                  <span>
                    <b>{g.site}</b> - {g.group}
                    {rows[key] && <span className="text-muted ms-2">({rows[key].length})</span>}
                  </span>
                  <i className="ti ti-chevron-down" />
                </button>
                {open === key && <div className="epp-atr-acc-body">{table(g)}</div>}
              </div>
            );
          })}
          {!setup.failed && setup.groups.length === 0 && (
            <div className="text-center text-muted py-4">You don't handle any site and payroll group with active staff.</div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppIncrementProjection;
