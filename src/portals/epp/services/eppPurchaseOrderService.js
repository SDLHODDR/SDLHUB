import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Purchase > Transaction > Purchase Order. */

const P = EPP_API.PURCHASE_ORDER;

// { canEdit, site, year, today, itemSers, suppliers, ordTypes, sites, dlvTerms, currencies, taxChaps, taxClasses,
//   taxEnvs, termOptions, orders, sizes, defaults, po|null, lines, terms }
export const getPurchaseOrder = (po = "", fromTask = false) =>
  eppRequest({ url: P.GET, method: "GET", params: { po, ...(fromTask ? { task: 1 } : {}) } });

// kind: ordTypes { itemSer } | supplier { supp } | exch { curr } | items { po } | item { po, item } | specs { po, line } | month { month }
export const getPoOptions = (kind, params = {}) =>
  eppRequest({ url: P.OPTIONS, method: "GET", params: { kind, ...params } });

// header -> { po, lines, terms }
export const savePurchaseOrder = (header) => eppRequest({ url: P.SAVE, method: "POST", data: header });

// { po, lines: [...] } (add) | { po, lineId, ... } (change) -> { po, lines, terms }
export const savePoLines = (payload) => eppRequest({ url: P.SAVE_LINES, method: "POST", data: payload });

// { po, itemCode, taxChap?, taxClass?, taxEnv, quantity, rate } -> { amount, tax, total } | null
export const previewPoTax = (payload) => eppRequest({ url: P.PREVIEW_TAX, method: "POST", data: payload });

// { po, lineId, site: [{ id, text }], extra: [text] }
export const savePoSpecs = (payload) => eppRequest({ url: P.SAVE_SPECS, method: "POST", data: payload });

// action: deleteLine { lineId } | addTerm { code, descr } | deleteTerm { id } | send | reopen { remarks }
export const poAction = (action, po, extra = {}) =>
  eppRequest({ url: P.ACTION, method: "POST", data: { action, po, ...extra } });
