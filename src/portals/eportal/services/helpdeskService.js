import { eportalRequest } from "../../../shared/services/request";
import { eportalAPI } from "../../../shared/services/api";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Helpdesk (backend: api/eportal/helpdesk/). Dates are "YYYY-MM-DD". */

/* view "mine" = tickets I raised; "queue" = tickets of my desks / assigned to me. */
export const getHelpdesk = (
  { view = "mine", from = "", to = "", noFrom = false } = {},
  { signal } = {},
) =>
  eportalRequest({
    url: EPORTAL_API.HELPDESK.LIST,
    method: "POST",
    data: { view, from, to, ...(noFrom ? { noFrom: 1 } : {}) },
    signal,
  });

export const getHelpdeskTicket = (id, { signal } = {}) =>
  eportalRequest({
    url: EPORTAL_API.HELPDESK.TICKET,
    method: "POST",
    data: { id },
    signal,
  });

/* Text fields plus "documents[]" files. */
const toFormData = (fields, files = []) => {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null) formData.append(key, value);
  });
  files.forEach((file) => formData.append("documents[]", file));
  return formData;
};

/* payload: { deskId, category, priority, title, description (HTML), files: File[] } */
export const raiseHelpdeskTicket = ({ files = [], ...fields }) =>
  eportalRequest({
    url: EPORTAL_API.HELPDESK.RAISE,
    method: "POST",
    data: toFormData(fields, files),
    headers: { "Content-Type": "multipart/form-data" },
  });

/*
 * One step on a ticket. payload: { id, action, remarks?, assignTo?, deskId?, priority?,
 * rating?, feedback?, files?: File[] }. Actions: comment, note, assign, start, wait,
 * resolve, confirm, reopen, cancel, transfer, priority.
 */
export const helpdeskTicketAction = ({ files = [], ...fields }) =>
  eportalRequest({
    url: EPORTAL_API.HELPDESK.ACTION,
    method: "POST",
    data: toFormData(fields, files),
    headers: { "Content-Type": "multipart/form-data" },
  });

/* Opens an attached file in a new tab. */
export const openHelpdeskDocument = async (docId) => {
  // Opened before the request so the browser does not block it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const response = await eportalAPI.get(EPORTAL_API.HELPDESK.VIEW_DOCUMENT, {
      params: { id: docId },
      responseType: "blob",
    });
    const url = URL.createObjectURL(response.data);
    if (tab) tab.location.href = url;
    else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    tab?.close();
    throw error;
  }
};

/* ---------- Maintenance > Helpdesk Setup (admin) ---------- */

export const getHelpdeskSetup = ({ signal } = {}) =>
  eportalRequest({
    url: EPORTAL_API.HELPDESK.SETUP,
    method: "POST",
    data: {},
    signal,
  });

/* payload: { id?, deptId (new only), managerCode, status: "A" | "I", members: [empCode] } */
export const saveHelpdeskDesk = (payload) =>
  eportalRequest({
    url: EPORTAL_API.HELPDESK.SAVE_DESK,
    method: "POST",
    data: payload,
  });
