import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  calcMrpLevel,
  calcMrpPlan,
  getMrpCalc,
  getMrpJobs,
  getMrpLevel,
  getMrpMaterials,
  printMrpCalc,
} from "../../../services/eppMrpCalcService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTabs from "../../../components/common/EppTabs";
import { ok } from "../../outward/outwardUtils";
import MrpPlanTable from "./MrpPlanTable";
import MrpLevelTable from "./MrpLevelTable";
import MrpMaterials from "./MrpMaterials";
import { PLAN_TAB, levelTab, planErrors, isWhole, toNum } from "./mrpCalcUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./mrpCalc.css";

const TITLE = "MRP Calculation";
const POLL_MS = 3000;

const typedOf = (plan) =>
  Object.fromEntries(
    (plan || []).map((r) => [r.itemCode, { fpQty: r.fpQty || "", bomCode: r.bomCode || "", batches: r.batches || "" }]),
  );

/*
 * EPP > Production > Transaction > MRP Calculation (old mrp_calc.php): material requirement planning of a month.
 * Filling Plan: the month and Get Data show the confirmed sales forecast items with the opening stock, the forecast per
 * period and the BOM; the filling plan quantity and WO planned per item, then Calculate Plan, which queues the database jobs.
 * While they run the page shows "Calculating..." and reloads when they are done. Level 1.. (the jobs' sub-assemblies): WO
 * planned per item, then Calculate (the next level). RM / PM: the materials needed. Report: the PDF. The picker beside the
 * title opens an earlier month of the year; Cancel goes back to an empty form.
 */
const EppMrpCalc = ({ entry }) => {
  const [data, setData] = useState(null); // { canEdit, months, calcs } | { failed }
  const [month, setMonth] = useState("");
  const [view, setView] = useState(null); // { month, monthText, calc, periods, plan, levels, jobs }
  const [typed, setTyped] = useState({}); // { itemCode: { fpQty, bomCode, batches } }
  const [tab, setTab] = useState(PLAN_TAB);
  const [levels, setLevels] = useState({}); // { level: { rows, typed: { key: batches } } }
  const [materials, setMaterials] = useState({}); // { RM: rows, PM: rows }
  const [rowErrors, setRowErrors] = useState({});
  const [monthError, setMonthError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tabLoading, setTabLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | plan | level | print
  const seq = useRef(0);
  const tabRef = useRef(PLAN_TAB); // the open tab, for the reload after the jobs
  const goTab = (k) => {
    tabRef.current = k;
    setTab(k);
  };

  const calc = view?.calc || null;
  const jobs = view?.jobs || { pending: 0, failed: 0 };
  const running = Boolean(calc) && jobs.pending > jobs.failed;

  const showView = (v, keepTab = false) => {
    setView(v);
    setMonth(v?.month || "");
    setTyped(typedOf(v?.plan));
    setLevels({});
    setMaterials({});
    setRowErrors({});
    setMonthError("");
    if (!keepTab) goTab(PLAN_TAB);
  };

  const load = async (params, keepTab = false) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getMrpCalc(params), "Unable to load the MRP calculation.");
      if (mine !== seq.current) return null;
      setData(res);
      showView(res.view, keepTab);
      return res.view;
    } catch (error) {
      if (mine === seq.current && !error?.cancelled) {
        if (error?.response?.data?.errors?.month) setMonthError(error.response.data.errors.month);
        handleError(error, { context: TITLE, fallback: "Unable to load the MRP calculation." });
        setData((p) => p || { failed: true, months: [], calcs: [] });
      }
      return null;
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const mine = ++seq.current;
    getMrpCalc({})
      .then((res) => mine === seq.current && setData(ok(res, "Unable to load the MRP calculation.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the MRP calculation." });
        setData({ failed: true, months: [], calcs: [] });
      });
  }, []);

  // After the jobs: the view again (new levels), and the open tab's rows.
  const reloadTab = async () => {
    const v = await load({ id: calcId }, true);
    if (!v) return;
    const open = tabRef.current;
    const lv = open.startsWith("lvl") ? Number(open.slice(3)) : 0;
    if (lv && !(v.levels || []).includes(lv)) goTab(PLAN_TAB);
    else openTab(open, v);
  };

  const openTab = async (key, v = view) => {
    goTab(key);
    const id = v?.calc?.id;
    if (!id || key === PLAN_TAB) return;
    const mine = ++seq.current;
    setTabLoading(true);
    try {
      if (key === "RM" || key === "PM") {
        const res = ok(await getMrpMaterials(id, key), "Unable to load the materials.");
        if (mine === seq.current) setMaterials((p) => ({ ...p, [key]: res.rows }));
      } else {
        const lv = Number(key.slice(3));
        const res = ok(await getMrpLevel(id, lv), "Unable to load the level.");
        if (mine === seq.current) {
          setLevels((p) => ({
            ...p,
            [lv]: { rows: res.rows, typed: Object.fromEntries(res.rows.map((r) => [r.key, r.batches || ""])) },
          }));
          setView((p) => (p ? { ...p, jobs: res.jobs } : p));
        }
      }
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to load." });
    } finally {
      if (mine === seq.current) setTabLoading(false);
    }
  };

  /* ---------- the jobs: polled while queued, then the page reloads ---------- */
  const calcId = calc?.id || "";
  useEffect(() => {
    if (!running) return undefined;
    let stop = false;
    const timer = setInterval(async () => {
      try {
        const j = ok(await getMrpJobs(calcId), "");
        if (stop) return;
        if (j.pending <= j.failed) {
          clearInterval(timer);
          if (j.failed > 0) {
            setView((v) => (v ? { ...v, jobs: j } : v));
            notifyError(`${j.failed} calculation job(s) failed. Please ask IT to check the database jobs.`);
          } else {
            notifySuccess("Calculation done.");
            reloadTab();
          }
        }
      } catch {
        // a failed poll is tried again on the next tick
      }
    }, POLL_MS);
    return () => {
      stop = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, calcId]);

  const startNew = () => {
    seq.current++;
    setLoading(false);
    setTabLoading(false);
    setBusy("");
    showView(null);
  };

  const getData = () => {
    if (!month) {
      setMonthError("Please select the transaction month.");
      return;
    }
    load({ month });
  };

  const scrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const calculatePlan = async () => {
    if (busy || running) return;
    const rows = view.plan || [];
    const { errors, any } = planErrors(rows, typed);
    setRowErrors(errors);
    if (Object.keys(errors).length) {
      notifyError("Please correct the marked rows.");
      return;
    }
    if (!any) {
      notifyError("Please enter the filling plan and WO planned of at least one item.");
      return;
    }
    const yes = await confirmAction(
      calc ? "Calculate the plan again?" : "Calculate the plan?",
      calc ? `${view.monthText}: the levels and RM / PM are worked out again.` : view.monthText,
    );
    if (!yes) return;
    const mine = ++seq.current;
    setBusy("plan");
    try {
      const payload = rows.map((r) => ({ itemCode: r.itemCode, ...typed[r.itemCode] }));
      const res = await calcMrpPlan(view.month, payload);
      const next = ok(res, "Unable to calculate the plan.");
      if (mine !== seq.current) return;
      notifySuccess(res.message);
      showView(next);
      if (next.calc && !(data.calcs || []).some((c) => c.value === next.calc.id)) {
        setData((p) => ({ ...p, calcs: [{ value: next.calc.id, label: next.calc.descr }, ...(p.calcs || [])] }));
      }
      scrollTop();
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to calculate the plan." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const calculateLevel = async (lv) => {
    if (busy || running) return;
    const l = levels[lv];
    const bad = l.rows.filter((r) => !isWhole(l.typed[r.key]));
    if (bad.length) {
      setRowErrors(Object.fromEntries(bad.map((r) => [r.key, "Whole number"])));
      notifyError("WO planned must be a whole number.");
      return;
    }
    setRowErrors({});
    if (!l.rows.some((r) => toNum(l.typed[r.key]) > 0)) {
      notifyError("Please enter WO planned of at least one item.");
      return;
    }
    const yes = await confirmAction("Calculate?", `Level ${lv - 1}: the next level is worked out again.`);
    if (!yes) return;
    const mine = ++seq.current;
    setBusy("level");
    try {
      const payload = l.rows.map((r) => ({ itemCode: r.itemCode, bomCode: r.bomCode, batches: l.typed[r.key] }));
      const res = await calcMrpLevel(calc.id, lv, payload);
      const next = ok(res, "Unable to calculate.");
      if (mine !== seq.current) return;
      notifySuccess(res.message);
      setLevels((p) => ({
        ...p,
        [lv]: { rows: next.rows, typed: Object.fromEntries(next.rows.map((r) => [r.key, r.batches || ""])) },
      }));
      setView((p) => ({ ...p, jobs: next.jobs }));
      scrollTop();
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to calculate." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const print = async () => {
    setBusy("print");
    try {
      await printMrpCalc(calc.id);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to print." });
    } finally {
      setBusy("");
    }
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const canEdit = Boolean(data.canEdit);
  const lock = Boolean(busy) || loading;
  const tabs = [
    { key: PLAN_TAB, label: "Filling Plan" },
    ...(view?.levels || []).map((n) => ({ key: levelTab(n), label: `Level ${n - 1}` })),
    { key: "RM", label: "RM", disabled: !calc },
    { key: "PM", label: "PM", disabled: !calc },
  ];
  const lv = tab.startsWith("lvl") ? Number(tab.slice(3)) : 0;

  const status = calc && (running || jobs.failed > 0) && (
    <div className={`alert ${running ? "alert-warning" : "alert-danger"} py-2 d-flex align-items-center gap-2`}>
      {running ? (
        <>
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          Calculating... ({jobs.pending - jobs.failed} job(s) queued). The page reloads when they are done.
        </>
      ) : (
        <>
          <i className="ti ti-alert-triangle" />
          {jobs.failed} calculation job(s) failed. Please ask IT to check the database jobs.
        </>
      )}
    </div>
  );

  const monthLine = view && (
    <div className="mb-2">
      Month : <b>{view.monthText}</b>
    </div>
  );

  const planTab = (
    <>
      <div className="row g-3 align-items-end mb-3">
        <div className="col-lg-3 col-md-5">
          <label className="form-label">
            Transaction Month <span className="text-danger">*</span>
          </label>
          <SDLReactSelect
            value={month}
            options={data.months || []}
            hasError={Boolean(monthError)}
            onChange={(v) => {
              setMonth(v || "");
              setMonthError("");
            }}
            isDisabled={lock || data.failed}
          />
          {monthError && <div className="text-danger small mt-1">{monthError}</div>}
        </div>
        <div className="col-auto d-flex gap-2">
          <button type="button" className="btn btn-primary" onClick={getData} disabled={lock || data.failed}>
            <i className="ti ti-list-search me-1" />
            Get Data
          </button>
          <CancelButton onClick={startNew} disabled={busy === "plan"} />
        </div>
        {calc && (
          <div className="col-auto ms-auto">
            <button type="button" className="btn btn-outline-success" onClick={print} disabled={lock}>
              <i className="ti ti-printer me-1" />
              Report
            </button>
          </div>
        )}
      </div>
      {view && (
        <>
          <MrpPlanTable
            periods={view.periods || []}
            rows={view.plan || []}
            typed={typed}
            errors={rowErrors}
            editable={canEdit}
            disabled={lock || running}
            onChange={(item, field, value) => {
              setTyped((p) => ({ ...p, [item]: { ...p[item], [field]: value } }));
              setRowErrors((p) => ({ ...p, [item]: "" }));
            }}
          />
          {canEdit && (view.plan || []).length > 0 && (
            <div className="epp-vnd-form-actions">
              <button type="button" className="btn btn-primary" onClick={calculatePlan} disabled={lock || running}>
                <i className="ti ti-calculator me-1" />
                {busy === "plan" ? "Calculating..." : "Calculate Plan"}
              </button>
            </div>
          )}
        </>
      )}
    </>
  );

  let body = planTab;
  if (tab !== PLAN_TAB) {
    if (tabLoading) body = <SDLPageLoader />;
    else if (lv) {
      const l = levels[lv];
      body = l ? (
        <>
          {monthLine}
          <MrpLevelTable
            rows={l.rows}
            typed={l.typed}
            errors={rowErrors}
            editable={canEdit}
            disabled={lock || running}
            onChange={(key, value) => {
              setLevels((p) => ({ ...p, [lv]: { ...p[lv], typed: { ...p[lv].typed, [key]: value } } }));
              setRowErrors((p) => ({ ...p, [key]: "" }));
            }}
          />
          {canEdit && l.rows.length > 0 && (
            <div className="epp-vnd-form-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => calculateLevel(lv)}
                disabled={lock || running}
              >
                <i className="ti ti-calculator me-1" />
                {busy === "level" ? "Calculating..." : "Calculate"}
              </button>
            </div>
          )}
        </>
      ) : null;
    } else {
      body = (
        <>
          {monthLine}
          <MrpMaterials rows={materials[tab] || []} ser={tab} />
        </>
      );
    }
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{screenName}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Production" },
            { text: entry?.menu.name || "Transaction" },
            { text: screenName },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">Material Requirement Planning</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-enq-picker">
                <SDLReactSelect
                  value={calc?.id || ""}
                  options={data.calcs || []}
                  onChange={(next) => next && next !== calc?.id && load({ id: next })}
                  placeholder={`Calculations (${(data.calcs || []).length})`}
                  isClearable={false}
                  isDisabled={data.failed || lock}
                />
              </div>
            </div>
          </div>

          {loading && <SDLPageLoader />}
          {busy && busy !== "print" && <SDLPageLoader />}
          {status}
          <EppTabs tabs={tabs} active={tab} onChange={(k) => k !== tab && !lock && openTab(k)}>
            {body}
          </EppTabs>
        </div>
      </div>
    </>
  );
};

export default EppMrpCalc;
