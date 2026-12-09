import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Purchase > Transaction > GRN Return. */

const R = EPP_API.GRN_RETURN;

// { canEdit, site, year, today, orders, returns, sizes, ret|null, lines, grns }
export const getGrnReturn = (id = "", fromTask = false) =>
  eppRequest({ url: R.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// kind: grns { po, id? } | month { month }
export const getGrnRetOptions = (kind, params = {}) =>
  eppRequest({ url: R.OPTIONS, method: "GET", params: { kind, ...params } });

// { tranId?, tranDate, poNo, grnNo, remarks }
export const saveGrnReturn = (header) => eppRequest({ url: R.SAVE, method: "POST", data: header });

// action: deleteLine { id } | reload | send
export const grnReturnAction = (action, tranId, extra = {}) =>
  eppRequest({ url: R.ACTION, method: "POST", data: { action, tranId, ...extra } });
