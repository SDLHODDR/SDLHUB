import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Stores > Transaction > Material Gatepass (P-Ret). */

const G = EPP_API.MAT_GPASS;

// { canEdit, site, newDate, minDate, maxDate, suppliers, passes, sizes, pass|null, lines }
export const getMatGpass = (id = "", fromTask = false) =>
  eppRequest({ url: G.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// A supplier's returned lots still to send back, with the stock as on the date -> { lines }
export const getMatGpassLots = (supp, date, id = "") =>
  eppRequest({ url: G.GET, method: "GET", params: { supp, date, id } });

// The site's gatepasses of a month (YYYY-MM)
export const getMatGpassMonth = (month) => eppRequest({ url: G.MONTH, method: "GET", params: { month } });

// { mpassNo?, date, suppCode, transName, boxes, lrNo, lrDate, lorryNo, remarks, lots: [{ key, quantity }], send? }
// -> { pass, lines }
export const saveMatGpass = (payload) => eppRequest({ url: G.SAVE, method: "POST", data: payload });

// An authorized gatepass's print, in a new tab.
export const printMatGpass = (id) => openEppPdf(G.PRINT, { id });
