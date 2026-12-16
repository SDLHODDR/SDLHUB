import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Consumption Return. */

const R = EPP_API.CONS_RETURN;

// { canEdit, site, newDate, minDate, maxDate, items, returns, sizes, ret|null, lines }
export const getConsReturn = (id = "", fromTask = false) =>
  eppRequest({ url: R.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// An item's issued lots, for a new return -> { lines }
export const getConsReturnLots = (item) => eppRequest({ url: R.LOTS, method: "GET", params: { item } });

// The site's returns of a month (YYYY-MM) -> [{ tranId, date, consOrder, item, remarks, lines, quantity, amount,
// madeBy, status, statusText }]
export const getConsReturnMonth = (month) => eppRequest({ url: R.MONTH, method: "GET", params: { month } });

// { tranId?, itemCode, tranDate, remarks, lots: [{ key, quantity }], send? } -> { ret, lines }
export const saveConsReturn = (payload) => eppRequest({ url: R.SAVE, method: "POST", data: payload });
