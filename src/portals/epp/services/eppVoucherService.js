import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* Accounts > Voucher, for the EPP year and site chosen. Field errors come back in error.data.errors. */

const get = (url, params) => eppRequest({ url, method: "GET", params });
const post = (url, data) => eppRequest({ url, method: "POST", data });
const V = EPP_API.VOUCHER;
const multipart = { "Content-Type": "multipart/form-data" };

/* ---- Journal Voucher ---- */

// { context, access, vouchers, sundryTypes, accounts[, voucher { id, date, ..., editable, canSend, lines }] }
export const getJournal = (id = "") => get(V.JV_GET, id ? { id } : undefined);
// Line form: { parties } of a sundry type / { cctrs, analyses } of an account
export const getJournalParties = (type) => get(V.JV_GET, { type });
export const getJournalAcct = (acct) => get(V.JV_GET, { acct });
// values = { id ("" = new), date, reversible, revDate, autoRev, remarks }; file = the document or null
export const saveJournal = (values, file) =>
  eppRequest({ url: V.JV_SAVE, method: "POST", data: toFormData(values, { document: file }), headers: multipart });
// values = { tranId, id ("" = new), type, code, acct, cctr, anal, drcr, amount, remarks }
export const saveJournalLine = (values) => post(V.JV_LINE_SAVE, values);
export const deleteJournalLine = (tranId, id) => post(V.JV_LINE_DELETE, { tranId, id });
export const sendJournal = (tranId) => post(V.JV_SEND, { tranId });
export const openJournalDoc = (id) => openEppFile(V.JV_DOC, { id });
export const openJournalPrint = (id) => openEppFile(V.JV_PRINT, { id });

/* ---- Miscellaneous (kind "MV") / Advance (kind "AV") Voucher ---- */

// { kind, context, access, vouchers, sundryTypes, creditTerms, dueOn, employees, lineAccounts, taxEnvs[, voucher, accounts, parties] }
export const getMisc = (kind, id = "") => get(V.MV_GET, id ? { kind, id } : { kind });
// { parties } of a sundry type / { info: { acct, cctr, crTerm, paidTillDate, msme }, accounts } of a party
export const getMiscParties = (kind, type) => get(V.MV_GET, { kind, type });
export const getMiscParty = (kind, type, code) => get(V.MV_GET, { kind, type, code });
// { cctrs, analyses } of an account
export const getMiscAcct = (kind, acct) => get(V.MV_GET, { kind, acct });
// { tax } of a line's amount and tax environment (nothing is kept)
export const getMiscTax = (kind, tranId, env, amount) => get(V.MV_GET, { kind, taxOf: tranId, env, amount });
// values = { id ("" = new), date, type, code, billNo, billDate, acct, cctr, crTerm, dueOn, submitDate, submitBy, remarks }
export const saveMisc = (kind, values, file) =>
  eppRequest({ url: V.MV_SAVE, method: "POST", data: toFormData({ ...values, kind }, { document: file }), headers: multipart });
// values = { tranId, id ("" = new), acct, cctr, anal, amount, env, hsn, remarks }
export const saveMiscLine = (kind, values) => post(V.MV_LINE_SAVE, { ...values, kind });
export const deleteMiscLine = (kind, tranId, id) => post(V.MV_LINE_DELETE, { kind, tranId, id });
// rows = [{ payId, amount }]
export const saveMiscAdj = (tranId, rows) => post(V.MV_ADJ_SAVE, { kind: "MV", tranId, rows });
export const sendMisc = (kind, tranId) => post(V.MV_SEND, { kind, tranId });
export const openMiscDoc = (kind, id) => openEppFile(V.MV_DOC, { kind, id });
export const openMiscPrint = (kind, id) => openEppFile(V.MV_PRINT, { kind, id });

/* ---- Fund Transfer ---- */

// { context, access, transfers, modes, banksFrom, banksTo, bcAccounts, analyses[, transfer, names, bcCctrs] }
export const getFund = (id = "") => get(V.FT_GET, id ? { id } : undefined);
// { bank: { sites, acct, acctName, cctr, cctrName, acctBc, cctrBc } }
export const getFundBank = (bank) => get(V.FT_GET, { bank });
// { cctrs } of the bank charges account
export const getFundAcct = (acct) => get(V.FT_GET, { acct });
// values = { id ("" = new), date, mode, bankFrom, siteFrom, bankTo, siteTo, refNo, refDate, amount, acctBc, cctrBc, bankCharges, anal, remarks }
export const saveFund = (values) => post(V.FT_SAVE, values);
export const sendFund = (tranId) => post(V.FT_SEND, { tranId });
export const openFundPrint = (id) => openEppFile(V.FT_PRINT, { id });

/* ---- Expense Voucher ---- */

// { context, access, vouchers, setups, sundryTypes, creditTerms[, voucher { ..., lines, columns, rows, docs }, accounts, parties, lineAccounts] }
export const getExpense = (id = "") => get(V.EX_GET, id ? { id } : undefined);
// { parties } of a sundry type
export const getExpenseParties = (type) => get(V.EX_GET, { type });
// { info: { acct, cctr, crTerm }, accounts } of a party
export const getExpenseParty = (type, code) => get(V.EX_GET, { type, code });
// { cctrs } of the header account
export const getExpenseAcct = (acct) => get(V.EX_GET, { acct });
// { cctrs, analyses, taxEnvs } of a line account for the expense description
export const getExpenseLineAcct = (setup, lineAcct) => get(V.EX_GET, { setup, lineAcct });
// { tax } of a line's amount and tax environment (nothing is kept)
export const getExpenseTax = (tranId, env, amount) => get(V.EX_GET, { taxOf: tranId, env, amount });
// values = { id ("" = new), date, setup, type, code, billNo, billDate, acct, cctr, crTerm, remarks }
export const saveExpense = (values) => post(V.EX_SAVE, values);
// values = { tranId, id ("" = new), acct, cctr, anal, hsn, env, amount, remarks }
export const saveExpenseLine = (values) => post(V.EX_LINE_SAVE, values);
export const deleteExpenseLine = (tranId, id) => post(V.EX_LINE_DELETE, { tranId, id });
// values = { <column id>: text }
export const saveExpenseRow = (tranId, line, values) => post(V.EX_ROW_SAVE, { tranId, line, values });
export const deleteExpenseRow = (tranId, line) => post(V.EX_ROW_DELETE, { tranId, line });
export const saveExpenseDocs = (tranId, files) =>
  eppRequest({ url: V.EX_DOCS_SAVE, method: "POST", data: toFormData({ tranId }, { documents: files }), headers: multipart });
export const deleteExpenseDoc = (tranId, id) => post(V.EX_DOC_DELETE, { tranId, id });
export const openExpenseDoc = (tranId, id) => openEppFile(V.EX_DOC, { tranId, id });
// action = "create" (makes the misc. voucher and sends it) | "confirm" (E-PAY)
export const createExpenseVoucher = (tranId, action) => post(V.EX_CREATE, { tranId, action });
