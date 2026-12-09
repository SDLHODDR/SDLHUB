import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > File Label: files of a department and their associate files. */

const F = EPP_API.FILE_LABEL;

// { canEdit, sites, depts, site, dept, types, files: [{ id, fileNo, name, ..., dets: [...] }] }
export const getFileLabels = (site = "", dept = "") =>
  eppRequest({ url: F.GET, method: "GET", params: { site, dept } });

// Opened from a "file_label" task: the associate file's file only (read-only).
export const getFileLabelOfDet = (det) => eppRequest({ url: F.GET, method: "GET", params: { det } });

// { id?, site, dept, name } -> { id, fileNo }
export const saveFileLabel = (file) => eppRequest({ url: F.SAVE, method: "POST", data: file });

// { fileId, type, openDate }
export const saveFileLabelDet = (det) => eppRequest({ url: F.SAVE_DET, method: "POST", data: det });

// { id, closeDate, retDate, remarks }
export const closeFileLabelDet = (det) => eppRequest({ url: F.CLOSE_DET, method: "POST", data: det });

// action: deleteFile | closeFile | deleteDet | sendDet
export const fileLabelAction = (action, id) => eppRequest({ url: F.ACTION, method: "POST", data: { action, id } });
