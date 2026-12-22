import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > Sale Return (Retail Sales). */

const R = EPP_API.RETAIL_RETURN;

// { canEdit, site, today, invoices (only with withList), inv|null }
export const getRetailReturn = (inv = "", withList = false) =>
  eppRequest({ url: R.GET, method: "GET", params: { inv, ...(withList ? { list: 1 } : {}) } });

// kind: month { month } | all -> the site's retail returns
export const getRetailReturnRows = (kind, params = {}) =>
  eppRequest({ url: R.GET, method: "GET", params: { kind, ...params } });

// The whole invoice back, authorized at once -> { id, crNo, inv }
export const returnRetailInvoice = (inv) =>
  eppRequest({ url: R.ACTION, method: "POST", data: { action: "return", inv } });

// The picker's search: invoices not returned matching the text -> [{value, label}]
export const findRetailInvoices = (q) => eppRequest({ url: R.GET, method: "GET", params: { kind: "find", q } });
