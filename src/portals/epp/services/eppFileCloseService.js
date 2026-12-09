import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > File Label > File-Bin Transfer: put closed associate files into a storage bin. */

const C = EPP_API.FILE_CLOSE;

// { sites, site, depts, dept, emps, emp, bins, defaultBin, rows: [{ id, fileNo, fileName, openDate, closeDate, retDate, empCode, empName, remarks }] }
export const getFileClose = (site = "", dept = "", emp = "") =>
  eppRequest({ url: C.GET, method: "GET", params: { site, dept, emp } });

// -> same shape as getFileClose, for the same picks after saving
export const saveFileClose = (site, dept, emp, bin, ids) =>
  eppRequest({ url: C.SAVE, method: "POST", data: { site, dept, emp, bin, ids } });
