import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > Sale Return. */

const S = EPP_API.SALE_RETURN;

// { canEdit, site, today, list, invoices, bins, ret|null, lines, summary, items }
export const getSaleReturn = (id = "", fromTask = false) =>
  eppRequest({ url: S.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// kind: invoice { inv, id } | lots { id, item } | month { month } | all
export const getSretOptions = (kind, params = {}) =>
  eppRequest({ url: S.OPTIONS, method: "GET", params: { kind, ...params } });

// { id?, invoiceId, retOpt, remarks } -> { ret, lines, summary, items }
export const saveSaleReturn = (header) => eppRequest({ url: S.SAVE, method: "POST", data: header });

// action: saveItem { item, lots } | saveBins { bins } | deleteLine { line } | send -> { ret, lines, summary, items }
export const sretAction = (action, id, extra = {}) =>
  eppRequest({ url: S.ACTION, method: "POST", data: { action, id, ...extra } });
