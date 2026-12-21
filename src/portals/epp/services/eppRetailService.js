import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > Retail Sales. */

const S = EPP_API.RETAIL_SALES;

// { canEdit, site, retailSite, siteOk, date, orders: [...], counts }
export const getRetail = () => eppRequest({ url: S.GET, method: "GET" });

// { line, lots: [{ lotNo, balance, qty, rate, mfgDate, expDate }] }
export const getRetailLots = (id) => eppRequest({ url: S.LOTS, method: "GET", params: { id } });

// action: fetch | createSo | createInvoice -> the list again; saveLots { id, lots } -> { lots }
export const retailAction = (action, extra = {}) =>
  eppRequest({ url: S.ACTION, method: "POST", data: { action, ...extra } });

/* Sales > Transaction > Retail Sales Order. */

const O = EPP_API.RETAIL_ORDER;

// { canEdit, site, date, items, states, kinds, taxEnv, pending }
export const getRetailOrder = () => eppRequest({ url: O.GET, method: "GET" });

// [{ lotNo, tp }]
export const getRetailOrderLots = (item) => eppRequest({ url: O.GET, method: "GET", params: { kind: "lots", item } });

// save { tranNo, custName, state, itemCode, lotNo, qty, ovd, tax, kind } | delete { id } -> { pending }
export const retailOrderAction = (action, extra = {}) =>
  eppRequest({ url: O.ACTION, method: "POST", data: { action, ...extra } });
