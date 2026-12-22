import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Op. Balance, for the EPP year and site chosen. Field errors come back in error.data.errors. */

const get = (url, params) => eppRequest({ url, method: "GET", params });
const post = (url, data) => eppRequest({ url, method: "POST", data });
const S = EPP_API.OP_BAL;

// GL Balance: { context, accounts, cctrs, rows }. values = { id ("" = new), acct, cctr, dr, cr }
export const getGlBal = () => get(S.GL_GET);
export const saveGlBal = (values) => post(S.GL_SAVE, values);

// Sundry Balance: { context, types, accounts } / { parties } / { defaults, rows, accounts }
export const getSundryBal = () => get(S.SUNDRY_GET);
export const getSundryParties = (type) => get(S.SUNDRY_GET, { type });
export const getSundryBalRows = (type, code) => get(S.SUNDRY_GET, { type, code });
// values = { id ("" = new), type, code, acct, cctr, dr, cr, adv }. Returns { rows, accounts }
export const saveSundryBal = (values) => post(S.SUNDRY_SAVE, values);

// Receivables (kind "rcv") / Payables (kind "pay"): { context, customers | types, tranSers, accounts }
const BILL = { rcv: [S.RCV_GET, S.RCV_SAVE], pay: [S.PAY_GET, S.PAY_SAVE] };
export const getOpenBills = (kind) => get(BILL[kind][0]);
// Payables only: { parties } of a sundry type
export const getBillParties = (kind, type) => get(BILL[kind][0], { type });
// { defaults, rows, accounts, tranSers } of a party
export const getBillRows = (kind, type, code) => get(BILL[kind][0], kind === "pay" ? { type, code } : { code });
// values = { tranId ("" = new), type, code, tranDate, dueDate, tranSer, acct, cctr, tot, adj, billNo, billDate }
export const saveOpenBill = (kind, values) => post(BILL[kind][1], values);

// The cost centres set up for an account (screen = "sundry" | "rcv" | "pay"); keep = the one the row has
const CCTR_URL = { sundry: S.SUNDRY_GET, rcv: S.RCV_GET, pay: S.PAY_GET };
export const getAcctCctrs = (screen, acct, keep = "") => get(CCTR_URL[screen], { cctrs: acct, keep });
