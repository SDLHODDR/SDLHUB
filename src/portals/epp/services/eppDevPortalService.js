import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { EPP_API } from "../config/eppApiConfig";

/*
 * System > Masters > Development Portal: development points (questions) for EPP / SFM /
 * HRMS with a log of comments and documents.
 */

const toFormData = (fields, documents = []) => {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => formData.append(key, value ?? ""));
  documents.forEach((file) => formData.append("documents[]", file));
  return formData;
};

// { types, statuses, isAdmin, mine: [{value, label}], titleMax, descMax, docMaxFiles }
export const getDevPortalOptions = () =>
  eppRequest({ url: EPP_API.DEV_PORTAL.OPTIONS, method: "GET" });

// filters: { from, to (YYYY-MM-DD), type, status, pointNo } -> { rows }
export const getDevPortalList = (filters) =>
  eppRequest({ url: EPP_API.DEV_PORTAL.LIST, method: "GET", params: filters });

// One point with its log: { id, date, type, title, description, status, statusText, closedOn, user,
//   canAddLog, canClose, log: [{ id, date, description, user, documents: [{ id, name }] }] }
export const getDevPortalQuestion = (id) =>
  eppRequest({ url: EPP_API.DEV_PORTAL.GET, method: "GET", params: { id } });

export const saveDevPortalQuestion = ({ type, title, description, documents }) =>
  eppRequest({
    url: EPP_API.DEV_PORTAL.SAVE,
    method: "POST",
    data: toFormData({ type, title, description }, documents),
    headers: { "Content-Type": "multipart/form-data" },
  });

export const addDevPortalLog = ({ id, description, documents }) =>
  eppRequest({
    url: EPP_API.DEV_PORTAL.ADD_LOG,
    method: "POST",
    data: toFormData({ id, description }, documents),
    headers: { "Content-Type": "multipart/form-data" },
  });

// date: YYYY-MM-DD
export const closeDevPortalQuestion = ({ id, date, remarks }) =>
  eppRequest({ url: EPP_API.DEV_PORTAL.CLOSE, method: "POST", data: { id, date, remarks } });

/*
 * Fetches a file with the login session and opens it in a new tab. A JSON error sent
 * back instead of the file becomes the thrown error's message.
 */
const openBlob = async (url, params) => {
  // Opened before the request so the browser does not block it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const response = await eppAPI.get(url, { params, responseType: "blob" });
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

/* Opens a document in a new tab. */
export const openDevPortalDocument = (docId) => openBlob(EPP_API.DEV_PORTAL.DOCUMENT, { id: docId });

/* Opens the PDF report of the points the list filters give (same filters as getDevPortalList). */
export const openDevPortalReport = (filters) => openBlob(EPP_API.DEV_PORTAL.REPORT, filters);
