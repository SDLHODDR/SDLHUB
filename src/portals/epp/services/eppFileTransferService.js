import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > File Label > File-Associate Transfer: put closed associate files into another one. */

const T = EPP_API.FILE_TRANSFER;

// { sites, site, files, file, targets, det, rows: [{ id, fileName, fileNo, openDate, closeDate, retDate, binNo, empCode, empName }] }
export const getFileTransfer = (site = "", file = "", det = "") =>
  eppRequest({ url: T.GET, method: "GET", params: { site, file, det } });

// -> same shape as getFileTransfer, for the same picks after the move
export const saveFileTransfer = (site, file, det, ids) =>
  eppRequest({ url: T.SAVE, method: "POST", data: { site, file, det, ids } });
