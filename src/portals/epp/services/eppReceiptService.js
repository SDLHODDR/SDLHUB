import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Accounts > Receipt > Receipt (old receipt.php): Save, Bill Details, Send For Authorization, Print. */

const R = EPP_API.RECEIPT;

// { context, list, receipt, lines, unadjusted, cctrs, sizes, canEdit, canAdd, canSend, canPrint, custBanks, cheques,
//   modes, banks, accounts, analysis, divisions, rndAcct }
export const getReceipt = (id = "") => eppRequest({ url: R.GET, method: "GET", params: id ? { id } : {} });
// From the "receipt" task (read-only), as getReceipt
export const getReceiptTask = (task) => eppRequest({ url: R.GET, method: "GET", params: { task } });
// The customer picker: [{ value, label }]
export const searchReceiptCustomers = (q) => eppRequest({ url: R.GET, method: "GET", params: { search: "cust", q } });
// The customer's PDC banks / cheque numbers: { custBanks, cheques }
export const getReceiptCustRefs = (cust) => eppRequest({ url: R.GET, method: "GET", params: { cust } });
// An account's cost centres: [{ value, label }]
export const getReceiptCctrs = (acct) => eppRequest({ url: R.GET, method: "GET", params: { cctrs: acct } });
// Bill Details: { dr: [bill], cr: [bill] }, bill { key, series, seriesText, divsn, refNo, refDate, total, adjusted, max,
// amount, ticked, proforma }
export const getReceiptBills = (id) => eppRequest({ url: R.GET, method: "GET", params: { bills: id } });
// action: save { ...form } (id "" = new) | bills { bills: { key: amount } } | send; answers as getReceipt(id)
export const receiptAction = (action, id, extra = {}) =>
  eppRequest({ url: R.SAVE, method: "POST", data: { ...extra, action, id } });
// The authorized receipt's voucher (PDF, new tab)
export const printReceipt = (id) => openEppPdf(R.PRINT, { id });
