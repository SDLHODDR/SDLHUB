import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { EPP_HOME } from "../../menu/eppMenuData";
import {
  getTaskTransferSetup,
  getTaskTransferTasks,
  saveTaskTransfer,
} from "../../services/eppTaskTransferService";
import "../../components/common/eppPickerLayout.css";
import "./codeTable/eppCodeTable.css";
import "./taskTransfer/eppTaskTransfer.css";

/** Tasks grouped by module, then task: [{ module, groups: [{ task, rows }] }]. */
const groupTasks = (tasks) => {
  const modules = [];
  tasks.forEach((t) => {
    let mod = modules[modules.length - 1];
    if (!mod || mod.module !== t.module) {
      mod = { module: t.module, groups: [] };
      modules.push(mod);
    }
    let grp = mod.groups[mod.groups.length - 1];
    if (!grp || grp.task !== t.task) {
      grp = { task: t.task, rows: [] };
      mod.groups.push(grp);
    }
    grp.rows.push(t);
  });
  return modules;
};

/*
 * EPP > System > Data Process > Task Transfer (old user_task_trf.php): pick the portal (EPP
 * or ePortal) and the employee whose pending tasks should move, choose who gets each task
 * (one by one, a whole task group, or all at once) and transfer. All chosen tasks move
 * together or none; each move is logged (BCS_USRTSK_TRFLOG).
 */
const EppTaskTransfer = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [portal, setPortal] = useState("");
  const [emp, setEmp] = useState("");
  const [result, setResult] = useState({ key: "", tasks: null });
  const [targets, setTargets] = useState({}); // { taskId: empCode }
  const [bulk, setBulk] = useState("");
  const [errors, setErrors] = useState({}); // { portal | emp | form | taskId: message }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getTaskTransferSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load Task Transfer", fallback: "Unable to load the page." });
        setSetup({ portals: [], employees: { E: [], M: [] }, active: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const key = portal && emp ? `${portal}|${emp}` : "";
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const [p, e] = key.split("|");
    getTaskTransferTasks(p, e)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the tasks.");
        if (active) setResult({ key, tasks: res.data.tasks });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load tasks", fallback: "Unable to load the tasks." });
        setResult({ key, tasks: [] });
      });
    return () => {
      active = false;
    };
  }, [key]);

  const employees = useMemo(() => setup?.employees?.[portal] || [], [setup, portal]);
  const empOptions = useMemo(
    () => employees.map((e) => ({ value: e.value, label: `${e.label} (${e.count})` })),
    [employees],
  );
  // Whom tasks can go to: active employees other than the one they're taken from.
  const toOptions = useMemo(() => (setup?.active || []).filter((e) => e.value !== emp), [setup, emp]);

  const loading = Boolean(key) && result.key !== key;
  const tasks = useMemo(() => (key && result.key === key ? result.tasks || [] : null), [key, result]);
  const grouped = useMemo(() => (tasks ? groupTasks(tasks) : []), [tasks]);
  const chosen = tasks ? tasks.filter((t) => targets[t.id]) : [];
  const fromLabel = employees.find((e) => e.value === emp)?.label || emp;

  const reset = () => {
    setTargets({});
    setBulk("");
    setErrors({});
  };

  const setTarget = (ids, value) => {
    setTargets((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        if (value) next[id] = value;
        else delete next[id];
      });
      return next;
    });
    setErrors((prev) => {
      const next = { ...prev, form: "" };
      ids.forEach((id) => delete next[id]);
      return next;
    });
  };

  const handleTransfer = async () => {
    if (saving || !tasks) return;
    if (!chosen.length) {
      setErrors((prev) => ({ ...prev, form: "Please select an employee to transfer at least one task to." }));
      return;
    }
    const byTarget = {};
    chosen.forEach((t) => {
      byTarget[targets[t.id]] = (byTarget[targets[t.id]] || 0) + 1;
    });
    const labelOf = (code) => toOptions.find((o) => o.value === code)?.label || code;
    const summary = Object.entries(byTarget)
      .map(([code, n]) => `${labelOf(code)}: ${n} task${n > 1 ? "s" : ""}`)
      .join("\n");
    const ok = await confirmAction(
      `Transfer ${chosen.length} task${chosen.length > 1 ? "s" : ""} from ${fromLabel}?`,
      summary,
    );
    if (!ok) return;

    setSaving(true);
    try {
      const transfers = Object.fromEntries(chosen.map((t) => [t.id, targets[t.id]]));
      const res = await saveTaskTransfer(portal, emp, transfers);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to transfer."), { data: res });
      notifySuccess(res.message || "Tasks transferred.");
      setSetup((prev) => ({ ...prev, employees: { ...prev.employees, [portal]: res.data.employees } }));
      setResult({ key, tasks: res.data.tasks });
      reset();
    } catch (error) {
      const fieldErrors = error?.data?.errors;
      if (fieldErrors && Object.keys(fieldErrors).length) {
        setErrors({ ...fieldErrors, form: error.message });
      } else handleError(error, { context: "Transfer tasks", fallback: "Unable to transfer the tasks." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "Task Transfer";
  if (setup === null) return <SDLPageLoader />;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "System" },
            { text: entry?.menu.name || "Data Process" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="row g-3 epp-tt-pick">
            <div className="col-md-4">
              <label className="form-label">
                Select Portal<span className="text-danger ms-1">*</span>
              </label>
              <SDLReactSelect
                value={portal}
                options={setup.portals}
                onChange={(next) => {
                  setPortal(next || "");
                  setEmp("");
                  reset();
                }}
                placeholder="Select portal"
                isClearable={false}
                isDisabled={setup.failed || saving}
              />
            </div>
            <div className="col-md-5">
              <label className="form-label">
                Employee<span className="text-danger ms-1">*</span>
                {portal && <span className="epp-tt-hint ms-2">{employees.length} with pending tasks</span>}
              </label>
              <SDLReactSelect
                value={emp}
                options={empOptions}
                onChange={(next) => {
                  setEmp(next || "");
                  reset();
                }}
                placeholder={portal ? "Select employee" : "Select the portal first"}
                isClearable={false}
                isDisabled={!portal || saving}
              />
            </div>
          </div>

          {!key && (
            <div className="epp-tt-empty">
              <b>{portal ? "Select the employee whose tasks should move" : "Select the portal and the employee"}</b>
              <span>Pending tasks created in the chosen EPP year are listed.</span>
            </div>
          )}

          {loading && <SDLPageLoader />}

          {tasks && (
            <>
              <div className="epp-tt-bar">
                <div className="epp-tt-from">
                  <span>Transfer from</span>
                  <b>{fromLabel}</b>
                  <span className="epp-mst-count">{tasks.length}</span>
                </div>
                {tasks.length > 0 && (
                  <div className="epp-tt-bulk">
                    <span>Transfer all to</span>
                    <div className="epp-tt-bulk-select">
                      <SDLReactSelect
                        value={bulk}
                        options={toOptions}
                        onChange={(next) => {
                          setBulk(next || "");
                          setTarget(
                            tasks.map((t) => t.id),
                            next || "",
                          );
                        }}
                        placeholder="Search employee"
                        isDisabled={saving}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="epp-tt-table-wrap">
                <table className="table epp-tt-table">
                  <thead>
                    <tr>
                      <th style={{ width: "110px" }}>Date</th>
                      <th style={{ width: "130px" }}>Transaction No</th>
                      <th>Description</th>
                      <th style={{ width: "200px" }}>Created By</th>
                      <th style={{ width: "300px" }}>Transfer To</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grouped.map((mod) => (
                      <ModuleRows
                        key={mod.module}
                        mod={mod}
                        targets={targets}
                        errors={errors}
                        toOptions={toOptions}
                        saving={saving}
                        onTarget={setTarget}
                      />
                    ))}
                    {!tasks.length && (
                      <tr>
                        <td colSpan={5} className="text-center text-muted py-4">
                          No pending tasks.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="epp-tt-actions">
                <div className="epp-tt-count">
                  {chosen.length ? (
                    <>
                      <b>{chosen.length}</b> of {tasks.length} task{tasks.length > 1 ? "s" : ""} to transfer
                    </>
                  ) : (
                    "Choose whom each task goes to"
                  )}
                  {errors.form && <div className="epp-tt-err">{errors.form}</div>}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setEmp("");
                    reset();
                  }}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleTransfer}
                  disabled={saving || !tasks.length}
                >
                  {saving ? "Transferring..." : "Transfer"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

/** One module's rows: its heading, then each task group with its own "all to" picker. */
const ModuleRows = ({ mod, targets, errors, toOptions, saving, onTarget }) => (
  <>
    <tr className="epp-tt-mod">
      <td colSpan={5}>{mod.module}</td>
    </tr>
    {mod.groups.map((grp) => {
      const ids = grp.rows.map((r) => r.id);
      const same = ids.every((id) => targets[id] && targets[id] === targets[ids[0]]) ? targets[ids[0]] : "";
      return (
        <GroupRows key={grp.task} grp={grp} ids={ids} same={same} {...{ targets, errors, toOptions, saving, onTarget }} />
      );
    })}
  </>
);

const GroupRows = ({ grp, ids, same, targets, errors, toOptions, saving, onTarget }) => (
  <>
    <tr className="epp-tt-grp">
      <td colSpan={4}>
        {grp.task}
        <span className="epp-tt-grp-n">{grp.rows.length}</span>
      </td>
      <td>
        {grp.rows.length > 1 && (
          <SDLReactSelect
            value={same}
            options={toOptions}
            onChange={(next) => onTarget(ids, next || "")}
            placeholder="All of this task to..."
            isDisabled={saving}
          />
        )}
      </td>
    </tr>
    {grp.rows.map((t) => (
      <tr key={t.id} className={targets[t.id] ? "is-on" : ""}>
        <td>{t.date}</td>
        <td className="epp-tt-code">{t.tranCode}</td>
        <td>
          {t.descr}
          {t.remarks && <div className="epp-tt-remarks">{t.remarks}</div>}
        </td>
        <td>{t.createdBy}</td>
        <td>
          <SDLReactSelect
            value={targets[t.id] || ""}
            options={toOptions}
            onChange={(next) => onTarget([t.id], next || "")}
            placeholder="Search employee"
            isDisabled={saving}
            hasError={Boolean(errors[t.id])}
          />
          {errors[t.id] && <div className="epp-tt-err">{errors[t.id]}</div>}
        </td>
      </tr>
    ))}
  </>
);

export default EppTaskTransfer;
