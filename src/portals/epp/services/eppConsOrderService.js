import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Consumption Order. */

const C = EPP_API.CONS_ORDER;

// { canEdit, site, newDate, minDate, maxDate, itemSers, orders, sizes, order|null, lines }
export const getConsOrder = (no = "", fromTask = false) =>
  eppRequest({ url: C.GET, method: "GET", params: { no, ...(fromTask ? { task: 1 } : {}) } });

// The site's orders of a month (YYYY-MM) -> [{ consOrder, date, itemSer, remarks, lines, orderedBy, status, statusText }]
export const getConsOrderMonth = (month) => eppRequest({ url: C.MONTH, method: "GET", params: { month } });

// Items that can be added -> [{ value, label, unit }]
export const getConsOrderItems = (no) => eppRequest({ url: C.ITEMS, method: "GET", params: { no } });

// { consOrder?, orderDate, itemSer, remarks } -> { order, lines }
export const saveConsOrder = (header) => eppRequest({ url: C.SAVE, method: "POST", data: header });

// Add: { no, lines: [{ itemCode, quantity }] }; change: { no, id, quantity } -> { order, lines }
export const saveConsOrderLines = (payload) => eppRequest({ url: C.SAVE_LINES, method: "POST", data: payload });

// action: deleteLine { id } | send
export const consOrderAction = (action, no, extra = {}) =>
  eppRequest({ url: C.ACTION, method: "POST", data: { action, no, ...extra } });
