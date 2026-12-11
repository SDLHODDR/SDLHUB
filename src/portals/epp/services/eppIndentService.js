import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Indent. */

const I = EPP_API.INDENT;

// { canEdit, site, newDate, itemSers, indents, sizes, indent|null, lines }
export const getIndent = (ind = "", fromTask = false) =>
  eppRequest({ url: I.GET, method: "GET", params: { ind, ...(fromTask ? { task: 1 } : {}) } });

// The site's indents of a month (YYYY-MM) -> [{ indNo, date, itemSer, remarks, lines, requestedBy, status, statusText }]
export const getIndentMonth = (month) => eppRequest({ url: I.MONTH, method: "GET", params: { month } });

// Choices for a line: { items, priorities, suppliers, packings, defaultPriority } (item: the line's own, when changing)
export const getIndentOptions = (ind, item = "") =>
  eppRequest({ url: I.OPTIONS, method: "GET", params: { ind, ...(item ? { item } : {}) } });

// { indNo?, itemSer, remarks } -> { indent, lines }
export const saveIndent = (header) => eppRequest({ url: I.SAVE, method: "POST", data: header });

// { ind, id?, itemCode, priority, quantity, suppCode, packCode, reqDate, instruction, remarks } -> { indent, lines }
export const saveIndentLine = (line) => eppRequest({ url: I.SAVE_LINE, method: "POST", data: line });

// action: deleteLine { id } | send
export const indentAction = (action, ind, extra = {}) =>
  eppRequest({ url: I.ACTION, method: "POST", data: { action, ind, ...extra } });
