import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Sales > Transaction > Claims. */

const S = EPP_API.CLAIM;

// from the menu: { id } (view only); from a claim task: { task }; Claims - Expired: { id, expired: true }
// -> { list, claim|null, lines, totals, step|null, storeEmps, transporters, creditNotes, expAmt }
export const getClaim = ({ id = "", task = "", expired = false } = {}) =>
  eppRequest({ url: S.GET, method: "GET", params: task ? { task } : { id, ...(expired ? { expired: 1 } : {}) } });

// kind: month { month } | all | docs { id, task? } | log { id, task? } | line { task, det, site?, lot?, invoice? }
//       | addItems { task } | addLots { task, item, invoice?, lot? }
export const getClaimOptions = (kind, params = {}) =>
  eppRequest({ url: S.OPTIONS, method: "GET", params: { kind, ...params } });

// action: saveLine / calc { det, site, invoice, lot, mfg, exp, mrp, rate, qty, scheme, taxEnv } | addItem { item, lot,
// invoice, mfg, qty, mrp } | mark { ids, status: D|X } | delete { ids } | receipt { receivedOn, lrNo, lrDate, articles,
// transporter } | settle { full } -> { claim, lines, totals }; Claims - Expired: task "" and { expired: 1, id } with
// saveLine / calc (calc: { schemeDisc, taxAmt, net, error, expiry, months })
export const claimAction = (action, task, extra = {}) =>
  eppRequest({ url: S.ACTION, method: "POST", data: { action, task, ...extra } });

// kind: claim | summary | destruction; from a task ({ task }) or the menu ({ id }, Claims - Expired: { id, expired })
export const printClaim = (kind, { id = "", task = "", expired = false } = {}) =>
  openEppPdf(S.PRINT, { kind, ...(task ? { task } : { id, ...(expired ? { expired: 1 } : {}) }) });
