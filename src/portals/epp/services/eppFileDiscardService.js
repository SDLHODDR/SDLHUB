import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > File Label > Discard - Empty File: mark a holder's associate files Empty, or discard them. */

const D = EPP_API.FILE_DISCARD;

// { site, owners: [{ value, label, count }], type, emp, rows: [{ id, binNo, fileName, fileNo, openDate, closeDate, retDate, empName }] }
export const getFileDiscard = (type = "", emp = "") => eppRequest({ url: D.GET, method: "GET", params: { type, emp } });

// action: "empty" | "discard" -> same shape as getFileDiscard, for the same picks
export const saveFileDiscard = (action, type, emp, ids) =>
  eppRequest({ url: D.SAVE, method: "POST", data: { action, type, emp, ids } });
