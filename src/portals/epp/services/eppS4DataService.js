import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Masters > S4 Data (menu edit_s4_data.php). */

const C = EPP_API.S4_DATA;

// { canEdit, site, finEntity, periods: [{ value, label }], period, summary }
export const getS4Data = () => eppRequest({ url: C.GET, method: "GET" });

// A month's sheet: { period, prev, rows: [{ custCode, custName, seq, flag, clStock, target, crNote, order, desp, saved, carried }] }
export const getS4Period = (period) => eppRequest({ url: C.GET, method: "GET", params: { period } });

// Active customers (EppSearchSelect), not those already on the sheet
export const searchS4Customers = (q = "", skip = []) =>
  eppRequest({ url: C.GET, method: "GET", params: { cust: 1, q, skip: skip.join(",") } });

// -> { period, prev, rows, summary, saved, removed }
export const saveS4Data = (period, rows) => eppRequest({ url: C.SAVE, method: "POST", data: { period, rows } });
