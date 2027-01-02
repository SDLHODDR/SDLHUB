import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";
import { downloadFile } from "../../../shared/services/downloadFile";

/* Maintenance masters: Thumb Machine, Visitor, Standee Image. */

export const getThumbMachines = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.THUMB_MACHINES, method: "GET" });

/* { id, name, isNew } */
export const saveThumbMachine = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.THUMB_MACHINES, method: "POST", data: payload });

export const getVisitors = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.VISITORS, method: "GET" });

/* { id?, name, descr, visitDate, fromTime, toTime, status } */
export const saveVisitor = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.VISITORS, method: "POST", data: payload });

export const getStandeeImages = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.STANDEE_IMAGES, method: "GET" });

/* FormData: id?, descr, fromDate, toDate, status, image? */
export const saveStandeeImage = (formData) =>
  eportalRequest({
    url: EPORTAL_API.MASTERS.STANDEE_IMAGES,
    method: "POST",
    data: formData,
    headers: { "Content-Type": "multipart/form-data" },
  });

/* Same-origin image URL for previews (the session cookie goes with it). */
export const standeeImageUrl = (id, version = "") =>
  `${String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "")}/eportal${EPORTAL_API.MASTERS.STANDEE_IMAGE}?id=${encodeURIComponent(id)}${version ? `&v=${encodeURIComponent(version)}` : ""}`;

/* Maintenance > Masters: every list of the master table with its rows, in one request
   ([{ key, title, nameMax, coded, rows }]). Save and delete answer with the same lists. */
export const getMasterLists = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.DESCRIPTION_MASTERS, method: "GET", dedupe: true });

/* { category, id?, name, displayValue, displayOrder, status } */
export const saveMasterRow = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.DESCRIPTION_MASTERS, method: "POST", data: { action: "save", ...payload } });

export const deleteMasterRow = (category, id) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.DESCRIPTION_MASTERS, method: "POST", data: { action: "delete", category, id } });

/* Active rows of one master list for a form dropdown: [{ value, label }]. */
export const getMasterOptions = (category) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.OPTIONS, method: "GET", params: { category } });

/* Maintenance > Pending Authorizations (admin, read only): every open authorization task. */
export const getPendingAuthorizations = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.PENDING_AUTHORIZATIONS, method: "GET" });

export const exportPendingAuthorizations = async () => {
  const response = await eportalRequest({
    url: EPORTAL_API.MASTERS.PENDING_AUTHORIZATIONS,
    method: "GET",
    params: { export: 1 },
    responseType: "blob",
  });
  downloadFile(response, "Pending_Authorizations.xlsx");
};

/* One open authorization task, whoever it is with (admin), in the same shape as the task
   pages get it from getTable.php, so the same popup can be opened. */
export const getAuthorizationTask = (taskType, userTaskId) =>
  eportalRequest({
    url: EPORTAL_API.AUTHORIZATION.TASKTABLEDATA,
    method: "POST",
    data: { task_id: String(taskType), user_task_id: String(userTaskId) },
  });

/* Maintenance > Masters > System Parameters (EPT_SYS_PARAM):
   [{ id, label, title, hint, type, value, chgOn, chgBy }]. Save answers with the same list. */
export const getSysParams = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.SYS_PARAMS, method: "GET", dedupe: true });

/* { id, value } */
export const saveSysParam = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.SYS_PARAMS, method: "POST", data: payload });
