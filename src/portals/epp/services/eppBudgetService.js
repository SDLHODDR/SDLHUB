import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Accounts > Budget > Budget Groups (old budget_groups.php). */

const B = EPP_API.BUDGET;

// { canEdit, list, sites, types, checks, sizes[, budget, groups, periods[, group, lines, accounts, refs]] }
export const getBudget = (id = "", gid = "") =>
  eppRequest({ url: B.GET, method: "GET", params: { ...(id ? { id } : {}), ...(gid ? { gid } : {}) } });
// { cctrs, analyses } of an account (the line's own codes kept)
export const getBudgetAcctOptions = (acct, cctr = "", anal = "") =>
  eppRequest({ url: B.GET, method: "GET", params: { kind: "acct", acct, cctr, anal } });

// Each -> as getBudget for the budget (and group) open
const save = (data) => eppRequest({ url: B.SAVE, method: "POST", data });
export const saveBudget = (id, values) => save({ action: "budget", id, ...values });
export const deleteBudget = (id) => save({ action: "deleteBudget", id });
export const saveBudgetGroup = (budgetId, values) => save({ action: "group", budgetId, ...values });
export const deleteBudgetGroup = (budgetId, id) => save({ action: "deleteGroup", budgetId, id });
export const saveBudgetLine = (budgetId, gid, values) => save({ action: "line", budgetId, gid, ...values });
export const deleteBudgetLine = (budgetId, gid, key) => save({ action: "deleteLine", budgetId, gid, key });
export const reprocessBudget = (budgetId) => save({ action: "reprocess", budgetId });

// The Summary (kind summary) / Summary Details (kind detail) PDF of months from..to (YYYYMM)
export const printBudget = (kind, id, from, to) => openEppPdf(B.PRINT, { kind, id, from, to });
