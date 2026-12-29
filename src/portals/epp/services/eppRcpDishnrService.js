import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Receipt > Receipt Dishonour (old receipt_dishnr.php): Save, Send. */

const D = EPP_API.RCP_DISHNR;

// { context, list, dishonour, lines: { rows, dr, cr, advance }, receipts, sizes, canEdit, canAdd, canSend }
export const getRcpDishnr = (id = "") => eppRequest({ url: D.GET, method: "GET", params: id ? { id } : {} });
// From the "recp_dishnr" task (read-only), as getRcpDishnr
export const getRcpDishnrTask = (task) => eppRequest({ url: D.GET, method: "GET", params: { task } });
// action: save { date, receiptNo, remarks } (id "" = new) | send
export const rcpDishnrAction = (action, id, extra = {}) =>
  eppRequest({ url: D.SAVE, method: "POST", data: { ...extra, action, id } });
