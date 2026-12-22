import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { fetchEppFile, openEppFile, toFormData } from "./eppFileOpen";

/* Accounts > Transaction Setup. Field errors come back in error.data.errors. */

const get = (url, params) => eppRequest({ url, method: "GET", params });
const post = (url, data) => eppRequest({ url, method: "POST", data });
const S = EPP_API.ACCT_SETUP;

// IBCA Payment / IBCA Receipt / Fund Transfer. kind: pay | rcp | fund. { company, rows, options }
export const getAcctCtrl = (kind) => get(S.CTRL_GET, { kind });
// id "" = new. Returns { rows, options }
export const saveAcctCtrl = (kind, id, values) => post(S.CTRL_SAVE, { kind, id, values });

// A/c Instruction: { options, accounts } / { filter, rows, accounts }
export const getAcctInstOptions = () => get(S.INST_GET);
export const getAcctInst = (filter) => get(S.INST_GET, filter);
export const saveAcctInst = (filter, id, values) => post(S.INST_SAVE, { filter, id, values });
export const deleteAcctInst = (filter, id) => post(S.INST_SAVE, { filter, id, delete: true });

// Expense Setup: { list, options, sizes } / { setup } / { cctrs }
export const getExpSetups = () => get(S.EXP_GET);
export const getExpSetup = (id) => get(S.EXP_GET, { id });
export const getExpCctrs = (acct) => get(S.EXP_GET, { cctrs: acct });
export const saveExpSetup = (id, values) => post(S.EXP_SAVE, { id, values });
export const addExpSetupAcct = (setup, values) => post(S.EXP_ACCT_SAVE, { setup, values });
export const deleteExpSetupAcct = (setup, id) => post(S.EXP_ACCT_SAVE, { setup, id, delete: true });
export const saveExpSetupCol = (setup, id, values) => post(S.EXP_COL_SAVE, { setup, id, values });
export const deleteExpSetupCol = (setup, id) => post(S.EXP_COL_SAVE, { setup, id, delete: true });

// Statutory Calendar: { company, list, options, sizes } / { entry, options } / { title, items } / { task, item, entry }
export const getPayCals = () => get(S.CAL_GET);
export const getPayCal = (id) => get(S.CAL_GET, { id });
export const getPayCalLog = (id) => get(S.CAL_GET, { log: id });
export const getPayCalTask = (taskId) => get(S.CAL_GET, { task: taskId });
export const savePayCal = (id, values) => post(S.CAL_SAVE, { id, values });
export const deletePayCal = (id) => post(S.CAL_SAVE, { id, delete: true });
// values: { action, REF_DATE, ... }; doc: File or null
export const closePayCalTask = (task, values, doc) =>
  eppRequest({
    url: S.CAL_TASK_CLOSE,
    method: "POST",
    data: toFormData({ task, ...values }, { DOC: doc }),
    headers: { "Content-Type": "multipart/form-data" },
  });
export const openPayCalDoc = (item) => openEppFile(S.CAL_DOC, { item });

// PDC: { site, customers, sizes, view? } / { view }
export const getPdc = (cust = "") => get(S.PDC_GET, cust ? { cust } : {});
export const getPdcTask = (taskId) => get(S.PDC_GET, { task: taskId });
export const savePdc = (id, values) => post(S.PDC_SAVE, { id, values });
export const pdcAction = (id, action) => post(S.PDC_SAVE, { id, action });
export const sendPdcAuth = (cust) => post(S.PDC_SEND, { cust });

// PDC Mail: { site, company, period, types, templates, mailOn, rows? }
export const getPdcMail = (type = "") => get(S.PDCM_GET, type ? { type } : {});
// The mail the customer would get: { subject, paras, to, cc }
export const getPdcMailPreview = (type, cust, template) => get(S.PDCM_GET, { type, preview: cust, template });
// PDFs: the customer's receivable ageing (the mail's attachment) / the Collection Report
export const openPdcAgeing = (type, cust) => openEppFile(S.PDCM_PRINT, { type, ageing: cust });
export const openPdcCollection = (type) => openEppFile(S.PDCM_PRINT, { type, report: 1 });
// Returns { queued, noEmail, rows }
export const sendPdcMail = (type, template, custs) => post(S.PDCM_SEND, { type, template, custs });

// Balance Confirmation Mail. Returns { site, fin, types, date, mailOn }
export const getBalConf = () => get(S.BCM_GET, {});
// Returns { subs } for a sundry type
export const getBalConfSubTypes = (type) => get(S.BCM_GET, { subs: type });
// filter = { type, sub, date }. Returns { filter, rows }
export const getBalConfRows = (filter) => get(S.BCM_GET, filter);
// The mail the party would get: { subject, paras, to, cc }
export const getBalConfPreview = (filter, code, details) => get(S.BCM_GET, { ...filter, ...details, preview: code });
// PDFs the mail encloses (doc = "ageing" | "ledger"): an object URL to show, revoked by the caller
export const fetchBalConfDoc = (filter, code, doc) => fetchEppFile(S.BCM_PRINT, { ...filter, code, doc });
// Returns { queued, noEmail, rows }
export const sendBalConf = (filter, details, codes) => post(S.BCM_SEND, { ...filter, details, codes });
