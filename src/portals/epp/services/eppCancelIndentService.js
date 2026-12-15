import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Cancel Indent. */

const C = EPP_API.CANCEL_INDENT;

// { date, indents: [{ indNo, date, itemSer, dept, remarks, requestedBy, approvedBy, confDate, lines, enquiry }] }
export const getCancelIndentList = (date) => eppRequest({ url: C.GET, method: "GET", params: { date } });

// [{ id, itemCode, descr, unit, quantity, reqDate, instruction, remarks, ... }]
export const getCancelIndentLines = (ind) => eppRequest({ url: C.GET, method: "GET", params: { ind } });

// { indents: [indNo], date } -> as getCancelIndentList
export const cancelIndents = (indents, date) => eppRequest({ url: C.CANCEL, method: "POST", data: { indents, date } });
