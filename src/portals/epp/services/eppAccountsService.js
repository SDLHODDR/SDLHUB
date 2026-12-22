import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Masters: Chart of Account and the price lists. Field errors come back in error.data.errors. */

const get = (url, params) => eppRequest({ url, method: "GET", params });
const post = (url, data) => eppRequest({ url, method: "POST", data });
const A = EPP_API.ACCOUNTS;

// Chart of Account: { groups, subGroups, accounts, options, sizes: { TABLE: { COLUMN: size } } }
export const getChart = () => get(A.CHART);
// { code, currency, values, cctrs: [code], analysis: [code], udfs }
export const getAccount = (code) => get(A.CHART, { kind: "account", code });
// code "" = new. Returns { code, groups } / { code, subGroups } / { code, accounts, account }
export const saveAcctGroup = (code, values) => post(A.GROUP_SAVE, { code, values });
export const saveAcctSubGroup = (code, values) => post(A.SUB_GROUP_SAVE, { code, values });
export const saveAccount = (code, values, cctrs, analysis) => post(A.ACCOUNT_SAVE, { code, values, cctrs, analysis });
// id "" = new. Returns { udfs }
export const saveAccountUdf = (acct, id, values) => post(A.UDF_SAVE, { acct, id, values });
export const deleteAccountUdf = (acct, id) => post(A.UDF_SAVE, { acct, id, delete: true });

// Price lists. kind: base | special | derived | budgeted
export const getPriceListSetup = (kind) => get(A.PL_GET, { kind, view: "setup" });
export const getPriceListCategories = (kind, division) => get(A.PL_GET, { kind, view: "categories", division });
// view: items | csv | slabs | derive | budget, with its filters
export const getPriceListView = (kind, view, params) => get(A.PL_GET, { kind, view, ...params });
// Returns { code, lists }
export const savePriceListHeader = (kind, list, isNew, ratio = "") => post(A.PL_HEADER_SAVE, { kind, list, isNew, ratio });
// Returns { slabs, nextSlab, summary }
export const savePriceListSlabs = (kind, list, item, slabs, add) => post(A.PL_SLABS_SAVE, { kind, list, item, slabs, add });
export const uploadPriceList = (kind, list, rows) => post(A.PL_UPLOAD, { kind, list, rows });
export const confirmPriceList = (kind, list, division, category) => post(A.PL_CONFIRM, { kind, list, division, category });
export const recalcDerivedPriceList = (list, base, ratio, items) => post(A.PL_RECALC, { list, base, ratio, items });
export const saveBudgetedPriceList = (list, itemSer, effFrom, effTo, rates) =>
  post(A.PL_BUDGET_SAVE, { list, itemSer, effFrom, effTo, rates });
