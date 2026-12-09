import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > File Label > File Owner Transfer: hand associate files to another employee. */

const O = EPP_API.FILE_OWNER;

// { site, fromEmps: [{ value, label, count }], toEmps, emp, rows: [{ id, fileNo, fileName, binNo, openDate, closeDate, moved }] }
export const getFileOwnerTransfer = (emp = "") => eppRequest({ url: O.GET, method: "GET", params: { emp } });

// -> same shape as getFileOwnerTransfer, for empFrom after the hand-over
export const saveFileOwnerTransfer = (empFrom, empTo, ids) =>
  eppRequest({ url: O.SAVE, method: "POST", data: { empFrom, empTo, ids } });
