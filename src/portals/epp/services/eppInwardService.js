import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Inward: letters and couriers received, with documents. Dates are ISO. */

const I = EPP_API.INWARD;

// { today, site, modes, thrus, toOptions, docTypes, docMaxFiles, docMaxMb, listDays }
export const getInwardOptions = () => eppRequest({ url: I.OPTIONS, method: "GET" });

// { from, to, rows: [{ id, date, refNo, mode, thru, from, to, toName, place, subject, remarks, site, docs: [{ id, name }] }] }
export const getInwardList = (from, to) => eppRequest({ url: I.LIST, method: "GET", params: { from, to } });

// fields { id, date, refNo, mode, thru, from, to, place, subject, remarks }, documents File[] -> { record }
export const saveInward = (fields, documents = []) => {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => formData.append(key, value ?? ""));
  documents.forEach((file) => formData.append("documents[]", file));
  return eppRequest({ url: I.SAVE, method: "POST", data: formData, headers: { "Content-Type": "multipart/form-data" } });
};

export const deleteInward = (id) => eppRequest({ url: I.DELETE, method: "POST", data: { id } });

// -> { record } with the remaining documents
export const deleteInwardDoc = (docId) => eppRequest({ url: I.DELETE_DOC, method: "POST", data: { id: docId } });

/* Opens a document in a new tab (fetched with the login session). */
export const openInwardDocument = async (docId) => {
  // Opened before the request so the browser does not block it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const response = await eppAPI.get(I.DOCUMENT, { params: { id: docId }, responseType: "blob" });
    const objectUrl = URL.createObjectURL(response.data);
    if (tab) tab.location.href = objectUrl;
    else window.open(objectUrl, "_blank");
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (error) {
    tab?.close();
    const blob = error?.response?.data;
    if (blob instanceof Blob) {
      try {
        const body = JSON.parse(await blob.text());
        if (body?.message) error.message = body.message;
      } catch {
        // not JSON: keep the original error
      }
    }
    throw error;
  }
};
