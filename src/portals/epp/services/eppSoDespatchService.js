import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > SO Despatch. */

const S = EPP_API.SO_DESPATCH;

// { canEdit, site, year, today, list, orders, invTypes, eInvPending, rounding, sizes, desp|null, summary, declarations }
export const getDespatch = (id = "", fromTask = false) =>
  eppRequest({ url: S.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// kind: order { so } | states | details { id } | preview { id, sodet, lot, qty, rate, clg } | month { month } | all |
//       picklist { id }
export const getDespOptions = (kind, params = {}) =>
  eppRequest({ url: S.OPTIONS, method: "GET", params: { kind, ...params } });

// header -> { desp, summary, declarations }
export const saveDespatch = (header) => eppRequest({ url: S.SAVE, method: "POST", data: header });

// { id, lines: [{ sodetId, noArt, lots: [{ lotNo, binNo, qty }] }] } -> { desp, summary, declarations, lines }
export const saveDespDetails = (payload) => eppRequest({ url: S.SAVE_DETAILS, method: "POST", data: payload });

// action: declarations { ids } | send
export const despAction = (action, id, extra = {}) =>
  eppRequest({ url: S.ACTION, method: "POST", data: { action, id, ...extra } });
