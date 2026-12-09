import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Purchase > Transaction > PO Amendment. */

const A = EPP_API.PO_AMENDMENT;

// { canEdit, site, year, today, orders, amendments, taxEnvs, sizes, amendment|null, lines, orderLines }
export const getPoAmendment = (amd = "", fromTask = false) =>
  eppRequest({ url: A.GET, method: "GET", params: { amd, ...(fromTask ? { task: 1 } : {}) } });

// [{ amdNo, date, poNo, supplier, remarks, lines, status, statusText }]
export const getPoAmdMonth = (month) => eppRequest({ url: A.MONTH, method: "GET", params: { month } });

// { amdNo?, amdDate, poNo, remarks } -> { amendment, lines, orderLines }
export const savePoAmendment = (header) => eppRequest({ url: A.SAVE, method: "POST", data: header });

// { amd, id?, itemCode, quantity, rate, taxEnv, preview? }
export const savePoAmdLine = (payload) => eppRequest({ url: A.SAVE_LINE, method: "POST", data: payload });

// action: deleteLine { id } | send
export const poAmdAction = (action, amd, extra = {}) =>
  eppRequest({ url: A.ACTION, method: "POST", data: { action, amd, ...extra } });
