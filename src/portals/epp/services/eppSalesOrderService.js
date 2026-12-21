import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Sales > Transaction > Sales Order. */

const S = EPP_API.SALES_ORDER;

// { canEdit, site, year, defaultDate, cats, itemSers, billCustomers, crTerms, states, orders, sizes, defaults,
//   ordTypes, divisions, so|null, lines }
export const getSalesOrder = (so = "", fromTask = false) =>
  eppRequest({ url: S.GET, method: "GET", params: { so, ...(fromTask ? { task: 1 } : {}) } });

// kind: ordTypes { itemSer } | customer { cust, cat } | dlvCustomers { q, exact } | dlvAddress { cust } |
//       addresses { cust } | items { so } | item { so, item } | schemes { so, item, qty } |
//       split { so, item, qty, scheme } | month { month }
export const getSoOptions = (kind, params = {}) =>
  eppRequest({ url: S.OPTIONS, method: "GET", params: { kind, ...params } });

// header -> { so, lines }
export const saveSalesOrder = (header) => eppRequest({ url: S.SAVE, method: "POST", data: header });

// { so, lineId?, itemCode, quantity, scheme, taxEnv } | { so, update: [...] } | { so, upload: [...] } -> { so, lines }
export const saveSoLines = (payload) => eppRequest({ url: S.SAVE_LINES, method: "POST", data: payload });

// action: deleteLine { lineId } | deleteAll | send | reopen { remarks } | copy
export const soAction = (action, so, extra = {}) =>
  eppRequest({ url: S.ACTION, method: "POST", data: { action, so, ...extra } });

export const printSalesOrder = (so, fromTask = false) => openEppPdf(S.PRINT, { so, ...(fromTask ? { task: 1 } : {}) });
