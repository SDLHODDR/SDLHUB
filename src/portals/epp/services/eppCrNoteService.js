import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";
import { openEppPdf } from "./eppAllocOrderService";

/*
 * Accounts > Receipt > Misc Credit Note / Misc Debit Note (old misc_cr_customer.php / misc_dr_customer.php):
 * Save, Add Details, Invoice (credit notes), Send, Print. kind: "C" credit | "D" debit.
 */

const C = EPP_API.CR_NOTE;
const get = (kind, params) => eppRequest({ url: C.GET, method: "GET", params: { kind, ...params } });

// { kind, context, list, note, lines: { rows, total }, bills, adjusted, cctrs, sizes, canEdit, canAdd, canSend,
//   canPrint, divisions, accounts, lineAccounts }
export const getCrNote = (kind, id = "") => get(kind, id ? { id } : {});
// From a "misc_cr_note_rcp" / "misc_dr_note_rcp" task (read-only), as getCrNote
export const getCrNoteTask = (kind, task) => get(kind, { task });
// The site's customers matching what is typed: [{ value, label }]
export const searchCrNoteCustomers = (kind, q) => get(kind, { q });
// The customer's AR account and cost centre: { acct, cctr, cctrs }
export const getCrNoteCustomer = (kind, cust) => get(kind, { cust });
// An account's cost centres: [{ value, label }]
export const getCrNoteCctrs = (kind, acct) => get(kind, { cctrs: acct });
// A line account's { cctrs, analyses }
export const getCrNoteAcct = (kind, acct) => get(kind, { acct });
// The header (id "" = new) and an optional document
export const saveCrNote = (kind, id, values, file) =>
  eppRequest({
    url: C.SAVE,
    method: "POST",
    data: toFormData({ ...values, kind, action: "save", id }, { document: file }),
    headers: { "Content-Type": "multipart/form-data" },
  });
// action: line { acct, cctr, anal, amount } | deleteLine { lineId } | bills { bills: { key: amount } } | send
export const crNoteAction = (kind, action, id, extra = {}) =>
  eppRequest({ url: C.SAVE, method: "POST", data: { ...extra, kind, action, id } });
export const openCrNoteDoc = (kind, id) => openEppFile(C.DOC, { kind, id });
export const printCrNote = (kind, id) => openEppPdf(C.PRINT, { kind, id });
