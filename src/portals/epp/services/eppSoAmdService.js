import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > SO Amendment. */

const S = EPP_API.SO_AMD;

// { canEdit, site, today, remarksMax, list, orders, amd|null, lines, lineOptions }
export const getSoAmd = (id = "", fromTask = false) =>
  eppRequest({ url: S.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// kind: line { id, line } | schemes { id, item, qty } | month { month } | all
export const getSoAmdOptions = (kind, params = {}) =>
  eppRequest({ url: S.OPTIONS, method: "GET", params: { kind, ...params } });

// action: save { saleOrder, remarks } | saveLine { lineId, qty, scheme, taxEnv } | deleteLine { line } | send
// -> { amd, lines, lineOptions }
export const soAmdAction = (action, id, extra = {}) =>
  eppRequest({ url: S.ACTION, method: "POST", data: { action, id, ...extra } });
