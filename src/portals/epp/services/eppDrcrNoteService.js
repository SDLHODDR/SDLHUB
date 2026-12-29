import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Accounts > Receipt > Dr/Cr Note List (old drcr_notercp.php): sale return credit notes; authorized from "so_cr_note". */

const D = EPP_API.DRCR_NOTE;

// { context, customers, cust, custName, notes, note (with lines, taxes, totals), sizes, canEdit }
export const getDrcrNotes = (cust = "", id = "") =>
  eppRequest({ url: D.GET, method: "GET", params: { ...(cust ? { cust } : {}), ...(id ? { id } : {}) } });
// From a "so_cr_note" task: its note and the customer's notes
export const getDrcrNoteTask = (task) => eppRequest({ url: D.GET, method: "GET", params: { task } });
// Save Transaction Date (task: the open task it was opened from)
export const saveDrcrNoteDate = (id, date, task = "") =>
  eppRequest({ url: D.SAVE, method: "POST", data: { action: "date", id, date, task } });
export const printDrcrNote = (id) => openEppPdf(D.PRINT, { id });
