import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Adjustment Issue (type "I") and Adjustment Receipt (type "R"): the same endpoints. */

const A = EPP_API.ADJ_ISSUE;

// { canEdit, site, newDate, minDate, maxDate, itemSers, adjs, sizes, adj|null, lines }
export const getAdjIssue = (id = "", fromTask = false, type = "I") =>
  eppRequest({ url: A.GET, method: "GET", params: { type, id, ...(fromTask ? { task: 1 } : {}) } });

// The site's adjustments of a month (YYYY-MM) -> [{ tranId, date, itemSer, remarks, lines, madeBy, status, statusText }]
export const getAdjIssueMonth = (month, type = "I") =>
  eppRequest({ url: A.MONTH, method: "GET", params: { type, month } });

// Without item: { items }; with item: { unit, lots: [{ lot, bin, balance, rate, mfgDate, expDate, quantity }] }
// (receipt also: newLots: [{ lot, bin, rate, mfgDate, expDate, quantity }], bins)
export const getAdjIssueOptions = (id, item = "", type = "I") =>
  eppRequest({ url: A.OPTIONS, method: "GET", params: { type, id, ...(item ? { item } : {}) } });

// { tranId?, tranDate, itemSer, remarks } -> { adj, lines }
export const saveAdjIssue = (header, type = "I") =>
  eppRequest({ url: A.SAVE, method: "POST", data: { ...header, type } });

// Issue: { id, itemCode, lots: [{ lot, bin, quantity }] } -> { adj, lines }   (replaces the item's lines)
export const saveAdjIssueLots = (payload) => eppRequest({ url: A.SAVE_LOTS, method: "POST", data: payload });

// Receipt: { id, itemCode, lots: [{ lot, bin, quantity }], newLots: [{ lot, bin, rate, mfgDate, expDate, quantity }] }
export const saveAdjReceiptLots = (payload) => eppRequest({ url: A.SAVE_RECEIPT_LOTS, method: "POST", data: payload });

// action: deleteLine { itemCode, lot, bin } | send
export const adjIssueAction = (action, id, extra = {}, type = "I") =>
  eppRequest({ url: A.ACTION, method: "POST", data: { action, id, type, ...extra } });

/* Stores > Transaction > Adjustment Issue - Receipt (stock count: bulk issue / receipt). */

const B = EPP_API.ADJ_BULK;

// { canEdit, newDate, minDate, maxDate, itemSers, locations, adjs }
export const getAdjBulkSetup = () => eppRequest({ url: B.GET, method: "GET" });

// Any adjustment of the company, read-only -> { adj (with type, loc, bulk), lines }
export const getAdjBulkRecord = (id) => eppRequest({ url: B.GET, method: "GET", params: { id } });

// { tranDate, itemSer, loc } -> { issueNo, receiptNo, rows: [{ itemCode, descr, unit, lot, bin, balance, nowBalance, rate,
// mrp, mfgDate, expDate, quantity, adjType, adjQty }] }
export const getAdjBulkGrid = (criteria) => eppRequest({ url: B.GET, method: "GET", params: criteria });

// { tranDate, itemSer, loc, lines: [{ itemCode, lot, bin, quantity }] } -> the grid
export const saveAdjBulk = (payload) => eppRequest({ url: B.SAVE, method: "POST", data: payload });

// { tranDate, itemSer, loc } -> the grid (the bulk issue / receipt of the date + series are posted)
export const confirmAdjBulk = (criteria) => eppRequest({ url: B.CONFIRM, method: "POST", data: criteria });
