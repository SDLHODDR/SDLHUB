import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Stock Transfer - Site. */

const S = EPP_API.STOCK_TRF;

// { canEdit, site, newDate, minDate, maxDate, targets, adjs, sizes, adj|null, lines }
export const getStockTrf = (id = "", fromTask = false) =>
  eppRequest({ url: S.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// The site's transfers of a month (YYYY-MM) -> [{ tranId, date, siteTo, remarks, lines, amount, madeBy, status, statusText }]
export const getStockTrfMonth = (month) => eppRequest({ url: S.MONTH, method: "GET", params: { month } });

// Without item: { items }; with item: { unit, bins, lots: [{ lot, bin, balance, rate, mfgDate, expDate, quantity, binTo }] }
export const getStockTrfOptions = (id, item = "") =>
  eppRequest({ url: S.OPTIONS, method: "GET", params: { id, ...(item ? { item } : {}) } });

// { tranId?, tranDate, siteTo, remarks } -> { adj, lines }
export const saveStockTrf = (header) => eppRequest({ url: S.SAVE, method: "POST", data: header });

// { id, itemCode, lots: [{ lot, bin, quantity, binTo }] } -> { adj, lines }   (replaces the item's lines)
export const saveStockTrfLots = (payload) => eppRequest({ url: S.SAVE_LOTS, method: "POST", data: payload });

// action: deleteLine { lineId } | send
export const stockTrfAction = (action, id, extra = {}) =>
  eppRequest({ url: S.ACTION, method: "POST", data: { action, id, ...extra } });
