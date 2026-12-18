import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Transaction > Production Plan (menu edit_production_plan.php; old code production_plan.php). */

const C = EPP_API.PROD_PLAN;
const get = (params) => eppRequest({ url: C.GET, method: "GET", params });
const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// { canEdit, months, plans, view|null }; view: { month, monthText, plan, periods, rows, counts }
export const getProdPlan = ({ id = "", month = "" } = {}) =>
  get({ ...(id ? { id } : {}), ...(month ? { month } : {}) });

// { type, rows } (F bulk batches / S semi finished) and { rows } (RM/PM)
export const getProdPlanBatches = (id, type) => get({ id, type });
export const getProdPlanMaterials = (id) => get({ id, rm: 1 });

// rows: [{ itemCode, series, quantity }] -> the view
export const calcProdPlan = (month, rows) => save({ action: "plan", month, rows });
// rows: [{ id, batches }] -> { view, type, rows }
export const calcSemiFinish = (id, rows) => save({ action: "semi", id, rows });
export const calcRawMaterial = (id, rows) => save({ action: "rm", id, rows });
