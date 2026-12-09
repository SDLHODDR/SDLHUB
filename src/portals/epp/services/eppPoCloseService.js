import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Purchase > Transaction > Close PO. */

const C = EPP_API.PO_CLOSE;

// { today, date, orders: [{ poNo, date, suppCode, suppName, currency, ordAmt, dlvAmt, lines, amdNo }] }
export const getPoCloseList = (date) => eppRequest({ url: C.GET, method: "GET", params: { date } });

// [{ itemCode, descr, quantity, dlvQty, tolerance, unit, rate, taxAmt, total }]
export const getPoCloseLines = (po) => eppRequest({ url: C.GET, method: "GET", params: { po } });

// { orders: [poNo], date } -> as getPoCloseList
export const closePurchaseOrders = (orders, date) =>
  eppRequest({ url: C.CLOSE, method: "POST", data: { orders, date } });
