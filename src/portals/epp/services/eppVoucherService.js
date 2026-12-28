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

/* ---- IBCA Payable (kind "P") / IBCA Receivable (kind "R") ---- */

// { context, access, ibcas, sites, sundryTypes[, ibca { id, date, siteTo, acctFrom..., amount, status, editable, canSend, lines }] }
export const getIbca = (kind, id = "") => get(V.IB_GET, id ? { kind, id } : { kind });
// { ctrl } of the IBCA setup from this site to siteTo / { parties } of a sundry type / { items } of a party for the IBCA
export const getIbcaCtrl = (kind, siteTo) => get(V.IB_GET, { kind, siteTo });
export const getIbcaParties = (kind, type) => get(V.IB_GET, { kind, type });
export const getIbcaItems = (kind, id, type, code) => get(V.IB_GET, { kind, id, type, code });
// values = { id ("" = new), date, siteTo, remarks }
export const saveIbca = (kind, values) => post(V.IB_SAVE, { ...values, kind });
// rows = [{ id, amount }] of the party's items (amount "" = not on the IBCA)
export const saveIbcaDet = (kind, tranId, type, code, rows) => post(V.IB_DET_SAVE, { kind, tranId, type, code, rows });
export const deleteIbcaDet = (kind, tranId, id) => post(V.IB_DET_DELETE, { kind, tranId, id });
export const sendIbca = (kind, tranId) => post(V.IB_SEND, { kind, tranId });

/* ---- Bank Reconciliation (final: no authorization) ---- */

// { context, access, banks, types } / with filter = { bank, from, to, type }: also list { rows, total, more }
export const getBankReco = (filter) => get(V.BR_GET, filter);
// rows = [{ id, date, amount }] of the entries ticked
export const saveBankReco = (filter, rows) => post(V.BR_SAVE, { ...filter, rows });
export const reverseBankReco = (filter, id) => post(V.BR_REVERSE, { ...filter, id });

/* ---- Netting of Journal Voucher ---- */

// { context, access, vouchers, typesFrom, typesTo, accounts, cctrs[, voucher { ..., sides, lines }] }
export const getNetting = (id = "") => get(V.NJ_GET, id ? { id } : undefined);
export const getNettingParties = (type) => get(V.NJ_GET, { type });
// { items } of a side (tab 1 | 2) for the details popup
export const getNettingItems = (id, tab) => get(V.NJ_GET, { id, tab });
// values = { id ("" = new), date, remarks, typeFrom, codeFrom, typeTo, codeTo }; file = the document or null
export const saveNetting = (values, file) =>
  eppRequest({ url: V.NJ_SAVE, method: "POST", data: toFormData(values, { document: file }), headers: multipart });
export const saveNettingDet = (tranId, tab, rows) => post(V.NJ_DET_SAVE, { tranId, tab, rows });
// values = { acct, cctr, amount, drcr } of a General Ledger line
export const saveNettingGl = (tranId, values) => post(V.NJ_GL_SAVE, { ...values, tranId });
export const deleteNettingLine = (tranId, id) => post(V.NJ_LINE_DELETE, { tranId, id });
export const saveNettingRnd = (tranId, values) => post(V.NJ_RND_SAVE, { ...values, tranId });
export const sendNetting = (tranId) => post(V.NJ_SEND, { tranId });
export const openNettingDoc = (id) => openEppFile(V.NJ_DOC, { id });

/* ---- Netting Off JV - Ac ---- */

export const getNettingAc = (id = "") => get(V.NA_GET, id ? { id } : undefined);
export const getNettingAcParties = (type) => get(V.NA_GET, { type });
/** An account's cost centres / analyses, and the voucher party's balance on it. */
export const getNettingAcAcct = (id, acct) => get(V.NA_GET, { id, acct });
export const saveNettingAc = (values, file) =>
  eppRequest({ url: V.NA_SAVE, method: "POST", data: toFormData(values, { document: file }), headers: multipart });
export const saveNettingAcLine = (values) => post(V.NA_LINE_SAVE, values);
export const deleteNettingAcLine = (tranId, id) => post(V.NA_LINE_DELETE, { tranId, id });
export const sendNettingAc = (tranId) => post(V.NA_SEND, { tranId });
export const openNettingAcDoc = (id) => openEppFile(V.NA_DOC, { id });

/* ---- SFM Expense / Incentive Voucher ---- */

export const getSfmExpense = (prd = "", div = "") => get(V.SFE_GET, prd || div ? { prd, div } : undefined);
export const fetchSfmExpense = (prd, div) => post(V.SFE_FETCH, { prd, div });
export const createSfmExpense = (values) => post(V.SFE_CREATE, values);
export const rejectSfmExpense = (prd, div, ids) => post(V.SFE_REJECT, { prd, div, ids });
export const resendSfmExpense = (prd, div) => post(V.SFE_RESEND, { prd, div });
export const getSfmIncentive = (date = "", div = "") => get(V.SFI_GET, date || div ? { date, div } : undefined);
export const fetchSfmIncentive = (date, div) => post(V.SFI_FETCH, { date, div });
export const createSfmAllowance = (date, div, ids) => post(V.SFI_ALLOWANCE, { date, div, ids });
export const rejectSfmIncentive = (date, div, ids) => post(V.SFI_REJECT, { date, div, ids });

/* ---- Bulk Voucher ---- */

export const getBulkVoucher = (id = "") => get(V.BV_GET, id ? { id } : undefined);
export const getBulkVoucherAcct = (acct) => get(V.BV_GET, { acct });
export const saveBulkVoucher = (values) => post(V.BV_SAVE, values);
export const saveBulkVoucherDet = (id, rows) => post(V.BV_DET_SAVE, { id, rows });
export const confirmBulkVoucher = (id) => post(V.BV_CONFIRM, { id });

/* ---- Purchase Voucher ---- */

// { context, access, vouchers, suppliers, creditTerms, dueOn, employees, accounts, rndAcct[, voucher { ..., grns, adjustments, returns, qcPending }] }
export const getPoVoucher = (id = "") => get(V.PV_GET, id ? { id } : undefined);
// { info: { crTerm, paidTillDate, msme } } of a supplier
export const getPoVoucherSupplier = (supp) => get(V.PV_GET, { supp });
// { grn } a GRN with its items
export const getPoVoucherGrn = (grn) => get(V.PV_GET, { grn });
// values = { id ("" = new), date, supp, crTerm, billNo, billDate, dueOn, submitBy, submitDate, remarks, rndAcct, rndAmt }
export const savePoVoucher = (values) => post(V.PV_SAVE, values);
export const savePoVoucherGrns = (tranId, rows) => post(V.PV_GRN_SAVE, { tranId, rows });
export const savePoVoucherAdj = (tranId, rows) => post(V.PV_ADJ_SAVE, { tranId, rows });
export const sendPoVoucher = (tranId) => post(V.PV_SEND, { tranId });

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
