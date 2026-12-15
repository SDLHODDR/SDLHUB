import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* Admin > Transaction > Insurance Docs and Insurance (letters and mail). */

const I = EPP_API.INSURANCE;

// { fy, rows, list }
export const getInsuranceDocs = () => eppRequest({ url: I.DOCS_GET, method: "GET" });
// docs: [{ docId, flag }], files: { FILE_<docId>: File }
export const saveInsuranceDocs = (docs, files) =>
  eppRequest({
    url: I.DOCS_SAVE,
    method: "POST",
    data: toFormData({ docs }, files),
    headers: { "Content-Type": "multipart/form-data" },
  });
export const openInsuranceDoc = (id) => openEppFile(I.FILE_VIEW, { id });
export const openInsuranceLetter = (emp) => openEppFile(I.FILE_VIEW, { letter: emp });

// { fy, sites, mailOn, letter, groups?, company?, rows? }
export const getInsurance = (site = "", groupFrom = "", groupTo = "") =>
  eppRequest({ url: I.GET, method: "GET", params: { site, groupFrom, groupTo } });
export const generateInsurance = (scope, letter) => eppRequest({ url: I.GENERATE, method: "POST", data: { ...scope, letter } });
export const sendInsuranceMail = (scope) => eppRequest({ url: I.SEND, method: "POST", data: scope });
