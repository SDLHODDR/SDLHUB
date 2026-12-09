import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Purchase > Transaction > Purchase Return. */

const R = EPP_API.PO_RETURN;

// { canEdit, site, year, today, orders, returns, sizes, ret|null, lines, grns, lots }
export const getPoReturn = (id = "", fromTask = false) =>
  eppRequest({ url: R.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// kind: grns { po } | stock { item } | month { month }
export const getPoRetOptions = (kind, params = {}) =>
  eppRequest({ url: R.OPTIONS, method: "GET", params: { kind, ...params } });

// { tranId?, tranDate, poNo, grnNo, remarks }
export const savePoReturn = (header) => eppRequest({ url: R.SAVE, method: "POST", data: header });

// { tranId, itemCode, lotNo, quantity }
export const savePoReturnLine = (payload) => eppRequest({ url: R.SAVE_LINE, method: "POST", data: payload });

// action: deleteLine { id } | send
export const poReturnAction = (action, tranId, extra = {}) =>
  eppRequest({ url: R.ACTION, method: "POST", data: { action, tranId, ...extra } });
