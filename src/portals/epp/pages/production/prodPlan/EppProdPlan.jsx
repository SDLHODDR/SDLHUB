import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  calcProdPlan,
  calcRawMaterial,
  calcSemiFinish,
  getProdPlan,
  getProdPlanBatches,
  getProdPlanMaterials,
} from "../../../services/eppProdPlanService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTabs from "../../../components/common/EppTabs";
import { ok } from "../../outward/outwardUtils";
import { showDate } from "../../attendance/attendanceUtils";
import PpPlanTable from "./PpPlanTable";
import PpBatchTable from "./PpBatchTable";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "../mrpCalc/mrpCalc.css";

const TITLE = "Production Plan";
const PLAN = "plan";
const BATCH_TABS = { F: "Bulk Batches", S: "Semi Finished" };
const isWhole = (v) => String(v ?? "").trim() === "" || /^\d{1,14}$/.test(String(v).trim());
const isBatchNo = (v) => String(v ?? "").trim() === "" || /^\d{1,11}(\.\d{1,3})?$/.test(String(v).trim());

const RM_COLUMNS = [
  { field: "series", header: "Item Series", sortable: true, style: { width: "110px" } },
  { field: "itemCode", header: "Item Code", sortable: true, style: { width: "130px" } },
  { field: "descr", header: "Description", sortable: true },
  {
    field: "required",
    header: "Required Quantity",
    className: "text-end",
    alignHeader: "right",
    style: { width: "150px" },
  },
  { field: "stock", header: "Stock", className: "text-end", alignHeader: "right", style: { width: "130px" } },
  { field: "order", header: "Order Quantity", className: "text-end", alignHeader: "right", style: { width: "140px" } },
];

const typedOf = (rows) => Object.fromEntries((rows || []).map((r) => [r.key, r.quantity || ""]));

/*
 * EPP > Production > Transaction > Production Plan (menu edit_production_plan.php; old code production_plan.php).
 * Filling Plan: the month and Get Data show the confirmed sales forecast items with the opening stock and the forecast per
 * period; the filling plan per item, then Calculate Production Plan. Bulk Batches: No of Batch, then Calculate Semi Finish.
 * Semi Finished: No of Batch, then Calculate Raw Material. RM/PM: the materials with the stock and the quantity to order.
 * The picker beside the title opens an earlier plan of the year; Cancel goes back to an empty form.
 */
const EppProdPlan = ({ entry }) => {
  const [data, setData] = useState(null); // { canEdit, months, plans } | { failed }
  const [month, setMonth] = useState("");
  const [view, setView] = useState(null); // { month, monthText, plan, periods, rows, counts }
  const [typed, setTyped] = useState({}); // filling plan { key: quantity }
  const [tab, setTab] = useState(PLAN);
  const [batches, setBatches] = useState({}); // { F|S: { rows, typed: { id: batches } } }
  const [materials, setMaterials] = useState(null);
  const [rowErrors, setRowErrors] = useState({});
  const [monthError, setMonthError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tabLoading, setTabLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | plan | F | S
  const seq = useRef(0);

  const plan = view?.plan || null;

  const showView = (v) => {
    setView(v);
    setMonth(v?.month || "");
    setTyped(typedOf(v?.rows));
    setBatches({});
    setMaterials(null);
    setRowErrors({});
    setMonthError("");
    setTab(PLAN);
  };

  useEffect(() => {
    const mine = ++seq.current;
    getProdPlan({})
      .then((res) => mine === seq.current && setData(ok(res, "Unable to load the production plan.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the production plan." });
        setData({ failed: true, months: [], plans: [] });
      });
  }, []);

  const load = async (params) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getProdPlan(params), "Unable to load the production plan.");
      if (mine !== seq.current) return;
      setData(res);
      showView(res.view);
    } catch (error) {
      if (mine === seq.current && !error?.cancelled) {
        if (error?.response?.data?.errors?.month) setMonthError(error.response.data.errors.month);
        handleError(error, { context: TITLE, fallback: "Unable to load the production plan." });
      }
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const batchState = (rows) => ({ rows, typed: Object.fromEntries(rows.map((r) => [r.id, r.batches || ""])) });

  const openTab = async (key) => {
    setTab(key);
    setRowErrors({});
    if (!plan || key === PLAN) return;
    const mine = ++seq.current;
    setTabLoading(true);
    try {
      if (key === "RM") {
        const res = ok(await getProdPlanMaterials(plan.tranId), "Unable to load the materials.");
        if (mine === seq.current) setMaterials(res.rows);
      } else {
        const res = ok(await getProdPlanBatches(plan.tranId, key), "Unable to load the batches.");
        if (mine === seq.current) setBatches((p) => ({ ...p, [key]: batchState(res.rows) }));
      }
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to load." });
    } finally {
      if (mine === seq.current) setTabLoading(false);
    }
  };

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

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return null;
      notifySuccess(res.message);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return next;
    } catch (error) {
      if (mine === seq.current && !error?.cancelled) handleError(error, { context: TITLE, fallback });
      return null;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const calculatePlan = async () => {
    if (busy) return;
    const rows = view.rows || [];
    const bad = rows.filter((r) => !isWhole(typed[r.key]));
    if (bad.length) {
      setRowErrors(Object.fromEntries(bad.map((r) => [r.key, "Whole number"])));
      notifyError("The filling plan must be a whole number.");
      return;
    }
    if (!rows.some((r) => Number(typed[r.key]) > 0)) {
      notifyError("Please enter the filling plan of at least one item.");
      return;
    }
    setRowErrors({});
    const yes = await confirmAction(
      plan ? "Calculate the production plan again?" : "Calculate the production plan?",
      plan ? `${view.monthText}: the batches and materials are worked out again.` : view.monthText,
    );
    if (!yes) return;
    const next = await run(
      "plan",
      () =>
        calcProdPlan(
          view.month,
          rows.map((r) => ({ itemCode: r.itemCode, series: r.series, quantity: typed[r.key] ?? "" })),
        ),
      "Unable to calculate the production plan.",
    );
    if (!next) return;
    showView(next);
    if (next.plan && !(data.plans || []).some((p) => p.value === next.plan.tranId)) {
      setData((p) => ({
        ...p,
        plans: [{ value: next.plan.tranId, label: `${next.plan.tranId} - ${next.monthText}` }, ...(p.plans || [])],
      }));
    }
  };

  const calculateBatches = async (type) => {
    if (busy) return;
    const b = batches[type];
    const bad = b.rows.filter((r) => !isBatchNo(b.typed[r.id]));
    if (bad.length) {
      setRowErrors(Object.fromEntries(bad.map((r) => [r.id, "Number, up to 3 decimals"])));
      notifyError("No of Batch must be a number (up to 3 decimals).");
      return;
    }
    setRowErrors({});
    const yes = await confirmAction(
      type === "F" ? "Calculate semi finish?" : "Calculate raw material?",
      type === "F"
        ? "The semi finished batches and their materials are worked out again."
        : "The semi finished materials are worked out again.",
    );
    if (!yes) return;
    const rows = b.rows.map((r) => ({ id: r.id, batches: b.typed[r.id] ?? "" }));
    const next = await run(
      type,
      () => (type === "F" ? calcSemiFinish(plan.tranId, rows) : calcRawMaterial(plan.tranId, rows)),
      "Unable to calculate.",
    );
    if (!next) return;
    setView(next.view);
    setMaterials(null);
    setBatches(type === "F" ? { F: batchState(next.rows) } : (p) => ({ ...p, S: batchState(next.rows) }));
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const canEdit = Boolean(data.canEdit);
  const lock = Boolean(busy) || loading;
  const counts = view?.counts || { F: 0, S: 0, RM: 0 };
  const tabs = [
    { key: PLAN, label: "Filling Plan" },
    { key: "F", label: BATCH_TABS.F, count: plan ? counts.F : null, disabled: !plan },
    { key: "S", label: BATCH_TABS.S, count: plan ? counts.S : null, disabled: !plan },
    { key: "RM", label: "RM/PM", count: plan ? counts.RM : null, disabled: !plan },
  ];

  const dateLine = plan && (
    <div className="mb-2">
      MRP Date : <b>{showDate(plan.date)}</b>
      <span className="text-muted ms-3">
        {plan.tranId} · {view.monthText}
      </span>
    </div>
  );

  let body;
  if (tab === PLAN) {
    body = (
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
            <CancelButton onClick={startNew} disabled={Boolean(busy)} />
          </div>
        </div>
        {view && (
          <>
            {dateLine}
            <PpPlanTable
              periods={view.periods || []}
              rows={view.rows || []}
              typed={typed}
              errors={rowErrors}
              editable={canEdit}
              disabled={lock}
              onChange={(key, value) => {
                setTyped((p) => ({ ...p, [key]: value }));
                setRowErrors((p) => ({ ...p, [key]: "" }));
              }}
            />
            {canEdit && (view.rows || []).length > 0 && (
              <div className="epp-vnd-form-actions">
                <button type="button" className="btn btn-primary" onClick={calculatePlan} disabled={lock}>
                  <i className="ti ti-calculator me-1" />
                  {busy === "plan" ? "Calculating..." : "Calculate Production Plan"}
                </button>
              </div>
            )}
          </>
        )}
      </>
    );
  } else if (tabLoading) {
    body = <SDLPageLoader />;
  } else if (tab === "RM") {
    body = (
      <>
        {dateLine}
        <SDLDataTable
          data={materials || []}
          columns={RM_COLUMNS}
          dataKey="key"
          rows={25}
          emptyMessage="No materials calculated for this month."
        />
      </>
    );
  } else {
    const b = batches[tab];
    body = b ? (
      <>
        {dateLine}
        <PpBatchTable
          rows={b.rows}
          typed={b.typed}
          errors={rowErrors}
          editable={canEdit}
          disabled={lock}
          empty={`No ${BATCH_TABS[tab].toLowerCase()} for this month.`}
          onChange={(id, value) => {
            setBatches((p) => ({ ...p, [tab]: { ...p[tab], typed: { ...p[tab].typed, [id]: value } } }));
            setRowErrors((p) => ({ ...p, [id]: "" }));
          }}
        />
        {canEdit && b.rows.length > 0 && (
          <div className="epp-vnd-form-actions">
            <button type="button" className="btn btn-primary" onClick={() => calculateBatches(tab)} disabled={lock}>
              <i className="ti ti-calculator me-1" />
              {busy === tab ? "Calculating..." : tab === "F" ? "Calculate Semi Finish" : "Calculate Raw Material"}
            </button>
          </div>
        )}
      </>
    ) : null;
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
            <h5 className="epp-mst-title">{screenName}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-enq-picker">
                <SDLReactSelect
                  value={plan?.tranId || ""}
                  options={data.plans || []}
                  onChange={(next) => next && next !== plan?.tranId && load({ id: next })}
                  placeholder={`Production Plans (${(data.plans || []).length})`}
                  isClearable={false}
                  isDisabled={data.failed || lock}
                />
              </div>
            </div>
          </div>

          {(loading || busy) && <SDLPageLoader />}
          <EppTabs tabs={tabs} active={tab} onChange={(k) => k !== tab && !lock && openTab(k)}>
            {body}
          </EppTabs>
        </div>
      </div>
    </>
  );
};

export default EppProdPlan;
