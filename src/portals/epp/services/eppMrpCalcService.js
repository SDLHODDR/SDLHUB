import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Production > Transaction > MRP Calculation (old mrp_calc.php). */

const C = EPP_API.MRP_CALC;
const get = (params) => eppRequest({ url: C.GET, method: "GET", params });
const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// { canEdit, months, calcs, view|null }; view: { month, monthText, calc, periods, plan, levels, jobs }
export const getMrpCalc = ({ id = "", month = "" } = {}) => get({ ...(id ? { id } : {}), ...(month ? { month } : {}) });

// { level, rows, jobs } / { ser, rows } / { pending, failed }
export const getMrpLevel = (id, level) => get({ id, level });
export const getMrpMaterials = (id, ser) => get({ id, ser });
export const getMrpJobs = (id) => get({ jobs: id });

// rows: [{ itemCode, bomCode, fpQty, batches }] -> the view
export const calcMrpPlan = (month, rows) => save({ action: "plan", month, rows });
// rows: [{ itemCode, bomCode, batches }] -> { level, rows, jobs }
export const calcMrpLevel = (id, level, rows) => save({ action: "level", id, level, rows });

export const printMrpCalc = (id) => openEppPdf(C.PRINT, { id });
