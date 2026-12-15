import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* Admin > Transaction > Form 16 Upload - Mail. */

const F = EPP_API.FORM16;

// { fy, groups, mailOn, rows? }
export const getForm16 = (type = "", groups = []) =>
  eppRequest({ url: F.GET, method: "GET", params: { type, groups: groups.join(",") } });
export const uploadForm16 = (file) =>
  eppRequest({
    url: F.UPLOAD,
    method: "POST",
    data: toFormData({}, { DOC_PATH: file }),
    headers: { "Content-Type": "multipart/form-data" },
  });
export const openForm16 = (file) => openEppFile(F.VIEW, { file });
export const sendForm16Mail = (type, groups, keys) => eppRequest({ url: F.SEND, method: "POST", data: { type, groups, keys } });
