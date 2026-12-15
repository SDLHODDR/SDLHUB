import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppModal from "../../components/common/EppModal";
import {
  dmsTranAction,
  getDmsStageLog,
  getDmsTran,
  openDmsDoc,
  saveDmsTran,
  saveDmsTranStages,
} from "../../services/eppDmsService";
import { DateField, SelectField } from "../attendance/AttendanceFields";
import { addDays, fieldErrors, showDate } from "../attendance/attendanceUtils";
import { TextField } from "../ticketBook/ticketBookFields";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const EMPTY = { projId: "", date: "", remarks: "" };
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", C: "bg-success" };
const rowClass = (s) => (s.status === "C" ? "st-done" : s.status === "P" ? (s.logs > 0 ? "st-log" : "st-open") : "");

/*
 * EPP > Admin > Transaction > DMS Transaction (old proj_transact.php). The owner starts a run
 * of a DMS (date, remarks), plans each stage (start date; the end follows from its days;
 * employee) and assigns the tasks: stages with no dependency go to their employees at once,
 * the others when the stage before is closed. Close Transaction (owner) moves the DMS's next
 * execution date on and closes any open stage task. The magnifier shows a stage's log.
 */
const EppDmsTransaction = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { list, projects, employees } | { failed }
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [plan, setPlan] = useState({}); // stageId -> { start, emp }
  const [errors, setErrors] = useState({});
  const [planErrors, setPlanErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(""); // "save" | "stages" | "assign" | "close"
  const [log, setLog] = useState(null); // { stage, rows | null }
  const formRef = useRef(null);
  const planRef = useRef(null);
  const seq = useRef(0);

  const show = (rec) => {
    setRecord(rec);
    setForm(rec ? { projId: rec.projId, date: rec.date, remarks: rec.remarks } : EMPTY);
    setPlan(rec ? Object.fromEntries(rec.stages.map((s) => [s.stageId, { start: s.start, emp: s.emp }])) : {});
    setErrors({});
    setPlanErrors({});
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const data = ok(await getDmsTran(id), "Unable to load the DMS transaction.");
      if (mine !== seq.current) return;
      setSetup({ list: data.list || [], projects: data.projects || [], employees: data.employees || [] });
      show(data.record || null);
    } catch (error) {
      if (mine !== seq.current) return;
      handleError(error, { context: "DMS Transaction", fallback: "Unable to load the DMS transaction." });
      setSetup((prev) => prev || { failed: true, list: [], projects: [], employees: [] });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (key) => (value) => {
    setForm((p) => ({ ...p, [key]: value }));
    setErrors((p) => ({ ...p, [key]: "" }));
  };

  const reloadList = (saved) =>
    setSetup((p) => {
      const label = `${saved.projLabel} - ${showDate(saved.date)}${saved.remarks ? ` - ${saved.remarks}` : ""}`;
      const has = p.list.some((o) => o.value === saved.id);
      return {
        ...p,
        list: has ? p.list.map((o) => (o.value === saved.id ? { value: saved.id, label } : o)) : [{ value: saved.id, label }, ...p.list],
      };
    });

  const handleSave = async () => {
    const e = {};
    if (!record && !form.projId) e.projId = "Please select the DMS.";
    if (!form.date) e.date = "Please enter the date.";
    if (!form.remarks.trim()) e.remarks = "Please enter the remarks.";
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setWorking("save");
    try {
      const res = await saveDmsTran({ ...form, id: record?.id || "" });
      const saved = ok(res, "Unable to save the DMS transaction.");
      notifySuccess(res.message);
      reloadList(saved);
      show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "DMS Transaction", fallback: "Unable to save the DMS transaction." });
    } finally {
      setWorking("");
    }
  };

  const setP = (stageId, key) => (value) => {
    setPlan((p) => ({ ...p, [stageId]: { ...p[stageId], [key]: value } }));
    setPlanErrors((p) => ({ ...p, [`${key}_${stageId}`]: "" }));
  };

  const handleSaveStages = async () => {
    const e = {};
    record.stages.forEach((s) => {
      if (!plan[s.stageId]?.start) e[`start_${s.stageId}`] = "Please enter the start date.";
      if (!plan[s.stageId]?.emp) e[`emp_${s.stageId}`] = "Please select the employee.";
    });
    setPlanErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(planRef.current);
      return;
    }
    setWorking("stages");
    try {
      const rows = record.stages.map((s) => ({ stageId: s.stageId, ...plan[s.stageId] }));
      const res = await saveDmsTranStages(record.id, rows);
      notifySuccess(res.message);
      show(ok(res, "Unable to save the stages."));
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setPlanErrors(fe);
      else handleError(error, { context: "DMS Transaction", fallback: "Unable to save the stages." });
    } finally {
      setWorking("");
    }
  };

  const runAction = async (action) => {
    const yes =
      action === "assign"
        ? await confirmAction("Assign the tasks?", "The stages with no dependency go to their employees now.")
        : await confirmAction(
            "Close this transaction?",
            "This DMS transaction will be closed. Any open task for this transaction will also be marked as closed.",
          );
    if (!yes) return;
    setWorking(action);
    try {
      const res = await dmsTranAction(record.id, action);
      notifySuccess(res.message);
      show(ok(res, "Unable to save."));
    } catch (error) {
      handleError(error, { context: "DMS Transaction", fallback: "Unable to save." });
    } finally {
      setWorking("");
    }
  };

  const openLog = async (s) => {
    setLog({ stage: s, rows: null });
    try {
      const rows = ok(await getDmsStageLog(record.id, s.stageId), "Unable to load the stage log.");
      setLog((p) => p && p.stage.stageId === s.stageId && { ...p, rows: rows || [] });
    } catch (error) {
      setLog(null);
      handleError(error, { context: "DMS Transaction", fallback: "Unable to load the stage log." });
    }
  };

  const openDoc = async (id) => {
    try {
      await openDmsDoc(id);
    } catch (error) {
      handleError(error, { context: "DMS Transaction", fallback: "Unable to open the document." });
    }
  };

  const pageTitle = entry?.screen.name || "DMS Transaction";
  if (setup === null) return <SDLPageLoader />;

  const busy = loading || Boolean(working) || setup.failed;
  const closed = record?.status === "C";
  const planEditable = Boolean(record?.canSaveStages);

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
              {record ? "Transaction Details" : "New Transaction"}
              {record && <Badge text={record.statusLabel} className={STATUS_BADGE[record.status] || "bg-secondary"} />}
              <span className="epp-atr-count">{setup.list.length} transactions</span>
            </h5>
            <div className="epp-atr-picker">
              <SDLReactSelect
                value={record?.id || ""}
                options={setup.list}
                onChange={(v) => load(v || "")}
                placeholder="Open a DMS transaction"
                isClearable
                isDisabled={busy}
              />
            </div>
          </div>

          <div ref={formRef}>
            <div className="row g-3">
              <div className="col-xl-3 col-md-4">
                <SelectField
                  label="DMS Name"
                  required
                  value={form.projId}
                  options={setup.projects}
                  onChange={set("projId")}
                  error={errors.projId}
                  disabled={busy || Boolean(record)}
                  placeholder={setup.projects.length ? "Please select" : "You own no DMS"}
                />
              </div>
              <div className="col-xl-3 col-md-4">
                <DateField label="Date" required value={form.date} onChange={set("date")} error={errors.date} disabled={busy || closed} />
              </div>
              <div className="col-xl-6 col-md-12">
                <TextField id="dmt-rem" label="Remarks" required plain value={form.remarks} onChange={set("remarks")} error={errors.remarks} disabled={busy || closed} maxLength={500} />
              </div>
            </div>
            {!closed && (
              <div className="epp-atr-btns">
                <SaveButton onClick={handleSave} isSubmitting={working === "save"} isEditing={Boolean(record)} disabled={busy} />
                {!record && <CancelButton onClick={() => show(null)} disabled={Boolean(working)} />}
              </div>
            )}
          </div>

          {record && (
            <>
              <div className="epp-atr-section">
                <i className="ti ti-list-details" /> Stages
                <span className="epp-atr-count">{record.stages.length}</span>
              </div>
              <div className="epp-atr-legend">
                <span>
                  <span className="swatch" style={{ background: "#fde2e1" }} />
                  Task open, no update yet
                </span>
                <span>
                  <span className="swatch" style={{ background: "#ffe1c4" }} />
                  Task open, updated
                </span>
                <span>
                  <span className="swatch" style={{ background: "#d7f3e4" }} />
                  Closed
                </span>
              </div>
              <div className="epp-atr-scroll" ref={planRef}>
                <table className="epp-atr-grid" style={{ minWidth: 900 }}>
                  <thead>
                    <tr>
                      <th style={{ width: "17%" }}>Label</th>
                      <th style={{ width: "15%" }}>Dependent</th>
                      <th className="num" style={{ width: "8%" }}>
                        Execution Day
                      </th>
                      <th style={{ width: "16%" }}>Start Date</th>
                      <th style={{ width: "12%" }}>End Date</th>
                      <th>Employee</th>
                      <th className="text-center" style={{ width: "6%" }}>
                        Log
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {record.stages.map((s) => {
                      const p = plan[s.stageId] || {};
                      const end = p.start ? addDays(p.start, Math.max(1, s.execDays) - 1) : "";
                      return (
                        <tr key={s.stageId} className={rowClass(s)}>
                          <td>{s.label}</td>
                          <td>{s.dependLabel}</td>
                          <td className="num">{s.execDays}</td>
                          <td>
                            {planEditable ? (
                              <DateField value={p.start || ""} onChange={setP(s.stageId, "start")} error={planErrors[`start_${s.stageId}`]} disabled={busy} />
                            ) : (
                              showDate(p.start)
                            )}
                          </td>
                          <td className="text-nowrap">{showDate(planEditable ? end : s.end)}</td>
                          <td>
                            {planEditable ? (
                              <SelectField value={p.emp || ""} options={setup.employees} onChange={setP(s.stageId, "emp")} error={planErrors[`emp_${s.stageId}`]} disabled={busy} placeholder="Please select" />
                            ) : (
                              setup.employees.find((o) => o.value === s.emp)?.label || s.emp
                            )}
                          </td>
                          <td className="text-center">
                            <button type="button" className="btn btn-sm btn-link p-0" title="Stage log" disabled={!s.detId} onClick={() => openLog(s)}>
                              <i className="ti ti-search fs-5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {record.stages.length === 0 && (
                      <tr>
                        <td colSpan={7} className="text-center text-muted">
                          This DMS has no stages. Add them in DMS Setup.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="epp-atr-btns">
                {planEditable && (
                  <SaveButton onClick={handleSaveStages} isSubmitting={working === "stages"} disabled={busy}>
                    Save Stages
                  </SaveButton>
                )}
                <CancelButton onClick={() => load("")} disabled={Boolean(working)} />
                {record.canAssign && (
                  <SaveButton className="btn-warning" onClick={() => runAction("assign")} isSubmitting={working === "assign"} disabled={busy}>
                    Assign Task
                  </SaveButton>
                )}
                {record.canClose && (
                  <SaveButton className="btn-success" onClick={() => runAction("close")} isSubmitting={working === "close"} disabled={busy}>
                    Close Transaction
                  </SaveButton>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {log && (
        <EppModal title={`Stage Log - ${log.stage.label}`} size="lg" onClose={() => setLog(null)}>
          {log.rows === null ? (
            <div className="text-center text-muted py-3">Loading...</div>
          ) : (
            <div className="epp-atr-scroll">
              <table className="epp-atr-grid">
                <thead>
                  <tr>
                    <th className="text-center" style={{ width: "6%" }}>
                      Sr
                    </th>
                    <th style={{ width: "15%" }}>Date</th>
                    <th style={{ width: "22%" }}>Employee</th>
                    <th>Remarks</th>
                    <th style={{ width: "22%" }}>Document</th>
                  </tr>
                </thead>
                <tbody>
                  {log.rows.map((r, i) => (
                    <tr key={i}>
                      <td className="text-center">{i + 1}</td>
                      <td className="text-nowrap">{showDate(r.date)}</td>
                      <td>{r.emp}</td>
                      <td>{r.remarks}</td>
                      <td>
                        {r.docs.map((d) => (
                          <button key={d.id} type="button" className="btn btn-sm btn-link p-0 d-block text-start" onClick={() => openDoc(d.id)}>
                            <i className="ti ti-download me-1" />
                            {d.name}
                          </button>
                        ))}
                      </td>
                    </tr>
                  ))}
                  {log.rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center text-muted">
                        No updates on this stage yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </EppModal>
      )}
    </>
  );
};

export default EppDmsTransaction;
