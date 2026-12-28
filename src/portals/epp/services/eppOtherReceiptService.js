import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Receipt > Other Receipt (old misc_receipt_other.php): Save, Add Details, Send. */

const O = EPP_API.OTHER_RECEIPT;

// { context, list, receipt, lines: { rows, total }, parties, sizes, canEdit, canAdd, canSend, types, modes, banks,
//   analysis, lineAccounts }
export const getOtherReceipt = (id = "") => eppRequest({ url: O.GET, method: "GET", params: id ? { id } : {} });
// From the "other_receipt" task (read-only), as getOtherReceipt
export const getOtherReceiptTask = (task) => eppRequest({ url: O.GET, method: "GET", params: { task } });
// A sundry type's parties: { parties }
export const getOtherReceiptParties = (type) => eppRequest({ url: O.GET, method: "GET", params: { type } });
// A line account's cost centres: [{ value, label }]
export const getOtherReceiptCctrs = (acct) => eppRequest({ url: O.GET, method: "GET", params: { cctrs: acct } });
// action: save { ...form } (id "" = new) | line { acct, cctr, amount, remarks } | deleteLine { lineId } | send
export const otherReceiptAction = (action, id, extra = {}) =>
  eppRequest({ url: O.SAVE, method: "POST", data: { ...extra, action, id } });
