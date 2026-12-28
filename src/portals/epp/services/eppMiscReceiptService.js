import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Accounts > Receipt > Misc Receipt (old misc_receipt.php): Save, Advance / Debit Note adjustments, Send, Print. */

const M = EPP_API.MISC_RECEIPT;

// { context, list, receipt, advances, adjusted, unadjusted, parties, accounts, cctrs, sizes, canEdit, canAdd, canSend,
//   canPrint, types, modes, banks, analysis, rndAccounts, rndAcct }
export const getMiscReceipt = (id = "") => eppRequest({ url: M.GET, method: "GET", params: id ? { id } : {} });
// From the "misc_receipt" task (read-only), as getMiscReceipt
export const getMiscReceiptTask = (task) => eppRequest({ url: M.GET, method: "GET", params: { task } });
// A sundry type's parties and accounts: { parties, accounts }
export const getMiscReceiptType = (type) => eppRequest({ url: M.GET, method: "GET", params: { type } });
// A party's account and cost center: { acct, cctr, cctrs }
export const getMiscReceiptParty = (type, code) => eppRequest({ url: M.GET, method: "GET", params: { type, code } });
// An account's cost centres: [{ value, label }]
export const getMiscReceiptCctrs = (acct) => eppRequest({ url: M.GET, method: "GET", params: { cctrs: acct } });
// action: save { ...form } (id "" = new) | adjust { advances: { key: amount }, rnd, rndAcct } | send; as getMiscReceipt
export const miscReceiptAction = (action, id, extra = {}) =>
  eppRequest({ url: M.SAVE, method: "POST", data: { ...extra, action, id } });
// The authorized receipt's print (PDF, new tab)
export const printMiscReceipt = (id) => openEppPdf(M.PRINT, { id });
