import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { downloadFile } from "../../../shared/services/downloadFile";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* Accounts > Payment, for the EPP year and site chosen. Field errors come back in error.data.errors. */

const get = (url, params) => eppRequest({ url, method: "GET", params });
const post = (url, data) => eppRequest({ url, method: "POST", data });
const P = EPP_API.PAYMENT;
const multipart = { "Content-Type": "multipart/form-data" };

/* ---- Payment Voucher ---- */

// { context, access, payments, sundryTypes, payModes, banks, tranTypes, analyses, rndAccounts, rndDefault[, payment, parties] }
export const getPayment = (id = "") => get(P.MP_GET, id ? { id } : undefined);
// { parties } of a sundry type / { info: { bank, branch, ifsc, acNo, chqName, paidTillDate, msme } } of a party
export const getPaymentParties = (type) => get(P.MP_GET, { type });
export const getPaymentParty = (type, code) => get(P.MP_GET, { type, code });
// { bank: { bcName, bcCctrName, ... } }
export const getPaymentBank = (bank) => get(P.MP_GET, { bank });
// { items: [{ id, ser, bill, refNo, date, tot, adjusted, left, amount, debit }] } / { history: [{ id, date, net }] }
export const getPaymentItems = (tranId) => get(P.MP_GET, { items: tranId });
export const getPaymentHistory = (tranId) => get(P.MP_GET, { history: tranId });
// values = { id ("" = new), date, type, code, sundryBank, sundryBranch, sundryIfsc, sundryAcno, payMode, chqName, refNo, bank,
//            tranType, bankCharges, anal, rndAcct, rndAmt, remarks }
export const savePayment = (values) => post(P.MP_SAVE, values);
// rows = [{ id, amount }]
export const savePaymentItems = (tranId, rows) => post(P.MP_ITEMS_SAVE, { tranId, rows });
export const deletePaymentItem = (tranId, id) => post(P.MP_ITEM_DELETE, { tranId, id });
export const sendPayment = (tranId) => post(P.MP_SEND, { tranId });
export const savePaymentRef = (tranId, values) => post(P.MP_REF_SAVE, { ...values, tranId });
export const openPaymentPrint = (id) => openEppFile(P.MP_PRINT, { id });

/* ---- Direct Payment ---- */

// { context, access, payments, sundryTypes, payModes, banks, analyses, employees, lineAccounts, taxEnvs[, payment, parties] }
export const getDirectPayment = (id = "") => get(P.DP_GET, id ? { id } : undefined);
export const getDirectPaymentParties = (type) => get(P.DP_GET, { type });
export const getDirectPaymentParty = (type, code) => get(P.DP_GET, { type, code });
// { cctrs, analyses } of a line account
export const getDirectPaymentAcct = (acct) => get(P.DP_GET, { acct });
// { tax } of a line's amount and tax environment (nothing is kept)
export const getDirectPaymentTax = (tranId, env, amount) => get(P.DP_GET, { taxOf: tranId, env, amount });
// values = { id ("" = new), date, type, code, sundryBank, sundryBranch, sundryIfsc, sundryAcno, payMode, chqName, bank, refNo,
//            refDate, remarks, anal, submitBy, submitDate }; file = the document or null
export const saveDirectPayment = (values, file) =>
  eppRequest({ url: P.DP_SAVE, method: "POST", data: toFormData(values, { document: file }), headers: multipart });
// values = { tranId, id ("" = new), acct, cctr, anal, hsn, env, amount, remarks }
export const saveDirectPaymentLine = (values) => post(P.DP_LINE_SAVE, values);
export const deleteDirectPaymentLine = (tranId, id) => post(P.DP_LINE_DELETE, { tranId, id });
export const sendDirectPayment = (tranId) => post(P.DP_SEND, { tranId });
export const saveDirectPaymentRef = (tranId, values) => post(P.DP_REF_SAVE, { ...values, tranId });
export const openDirectPaymentPrint = (id) => openEppFile(P.DP_PRINT, { id });
export const openDirectPaymentDoc = (id) => openEppFile(P.DP_DOC, { id });

/* ---- Debit / Credit Note Pay ---- */

// { context, access, suppliers[, supp, notes] }
export const getDrCrNotes = (supp = "") => get(P.DN_GET, supp ? { supp } : undefined);
// { note: { ..., lines } }
export const getDrCrNote = (id) => get(P.DN_GET, { id });
export const confirmDrCrNote = (tranId, values) => post(P.DN_CONFIRM, { ...values, tranId });

/* ---- Misc Debit Note / Misc Credit Note - Supplier (kind "D" / "C") ---- */

// { kind, title, context, access, notes, sundryTypes, divisions, accounts, lineAccounts[, note, parties] }
export const getMiscNote = (kind, id = "") => get(P.MN_GET, id ? { kind, id } : { kind });
export const getMiscNoteParties = (kind, type) => get(P.MN_GET, { kind, type });
// { info: { acct, cctr } }: the party's own account / cost centre
export const getMiscNoteParty = (kind, type, code) => get(P.MN_GET, { kind, type, code });
// { cctrs, analyses }
export const getMiscNoteAcct = (kind, acct) => get(P.MN_GET, { kind, acct });
// The header; `file`: the document (optional).
export const saveMiscNote = (kind, values, file) =>
  eppRequest({ url: P.MN_SAVE, method: "POST", data: toFormData({ ...values, kind }, { document: file }), headers: multipart });
export const saveMiscNoteLine = (kind, values) => post(P.MN_LINE_SAVE, { ...values, kind });
export const deleteMiscNoteLine = (kind, tranId, id) => post(P.MN_LINE_DELETE, { kind, tranId, id });
export const sendMiscNote = (kind, tranId) => post(P.MN_SEND, { kind, tranId });
export const openMiscNoteDoc = (kind, id, n) => openEppFile(P.MN_DOC, { kind, id, n });

/* ---- Payment Dishonor / Cancel ---- */

// { context, access, cancels, payments, revTypes[, cancel: { ..., payment, lines }] }
export const getPayCancel = (id = "") => get(P.PC_GET, id ? { id } : undefined);
// { payment, lines }: picking the payment of a new one
export const getPayCancelPayment = (payment) => get(P.PC_GET, { payment });
export const savePayCancel = (values) => post(P.PC_SAVE, values);
export const savePayCancelLines = (tranId, ids) => post(P.PC_LINES_SAVE, { tranId, ids });
export const sendPayCancel = (tranId) => post(P.PC_SEND, { tranId });

/* ---- Salary Payment ---- */

// { context, access, payments, payModes, banks, analyses, groups[, payment: { ..., lines }] }
export const getSalaryPayment = (id = "") => get(P.SP_GET, id ? { id } : undefined);
// { bank: { balName, balCctrName, bcName, bcCctrName } }
export const getSalaryPaymentBank = (bank) => get(P.SP_GET, { bank });
// { employees: [{ value, label }] }: employees with open bills, not on the payment (of the group, when given)
export const getSalaryPaymentEmployees = (tranId, group = "") => get(P.SP_GET, group ? { employees: tranId, group } : { employees: tranId });
// { employees: [{ emp, name, items }] }: the employees' bills (the details popup); emps or a group
export const getSalaryPaymentItems = (tranId, emps = [], group = "") =>
  get(P.SP_GET, emps.length ? { items: tranId, emps: emps.join(",") } : { items: tranId, group });
// values = { id ("" = new), date, bank, payMode, bankCharges, chqName, refNo, anal, remarks }
export const saveSalaryPayment = (values) => post(P.SP_SAVE, values);
// emps: the employees shown in the popup (their rows are replaced); rows: [{ id, amount }]
export const saveSalaryPaymentItems = (tranId, emps, rows) => post(P.SP_ITEMS_SAVE, { tranId, emps, rows });
export const deleteSalaryPaymentEmployee = (tranId, emp) => post(P.SP_EMP_DELETE, { tranId, emp });
export const sendSalaryPayment = (tranId) => post(P.SP_SEND, { tranId });
export const openSalaryPaymentPrint = (id) => openEppFile(P.SP_PRINT, { id });

/* ---- Mahapay Upload ---- */

// { context, access, date, payments: [{ id, bank, party, salary, remarks, net, statusText, uploaded, pendingWith, canPick, problem }], total }
export const getMahapay = (date = "") => get(P.MH_GET, date ? { date } : undefined);

/*
 * Makes the bank's upload file of the payments ticked (they are marked done) and downloads it.
 * A refusal comes back as JSON: thrown as an Error with its message and `errors` ({ pay_<id>: ... }).
 */
export const makeMahapayFile = async (date, ids) => {
  const json = async (blob) => {
    try {
      return JSON.parse(await blob.text());
    } catch {
      return null;
    }
  };
  const fail = (body, fallback) => Object.assign(new Error(body?.message || fallback), { errors: body?.errors || {}, handled: false });
  let response;
  try {
    response = await eppAPI.post(P.MH_FILE, { date, ids }, { responseType: "blob" });
  } catch (error) {
    const data = error?.response?.data;
    const body = data instanceof Blob ? await json(data) : data;
    if (body?.message) throw fail(body, "Unable to make the Maha Pay file.");
    throw error;
  }
  if (response.data?.type?.includes("application/json")) {
    throw fail(await json(response.data), "Unable to make the Maha Pay file.");
  }
  downloadFile(response, `mahapay_${date}.txt`);
};
