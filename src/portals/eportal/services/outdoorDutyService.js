import { eportalRequest } from "../../../shared/services/request"; // central handler
import { eportalAPI } from "../../../shared/services/api";
import { downloadFile } from "../../../shared/services/downloadFile";
import { EPORTAL_API } from "../config/eportalApiConfig";

export const getGPDataDetails = (payload = {}) => 
  eportalRequest({
    url: EPORTAL_API.GATEPASS.GPData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const outDoorDutyFetchData = () => 
  eportalRequest({
    url: EPORTAL_API.GATEPASS.GET_GP_LIST,
    method: "GET",
    dedupe: true,
    fallback: {
      status: false,
      data: [],
    },
  });

export const saveGPData = (payload = {}) => 
  eportalRequest({
    url: EPORTAL_API.GATEPASS.SAVEGPData,
    method: "POST",
    dedupe: true,
    data: payload,
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

export const saveGPDataAUTH = (payload = {}) => 
  eportalRequest({
    url: EPORTAL_API.GATEPASS.SAVEGPDataAuth,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const authGPData = async (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.AUTHGPData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const closeTaskData = async (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.CLOSETASKGPData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const rejectGPData = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.REJECTGPData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const sendauthGPDataDetails = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.SENDAUTHGPData,
    method: "POST",
    dedupe: true,
    data: payload,
  });
  
export const closeGPTicket = (payload = {}) => 
  eportalRequest({
    url: EPORTAL_API.GATEPASS.CLOSEGPData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const resendauthGPDataDetails = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.RESENDAUTHGPData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

// Approve ("A") or reject ("R") several outdoor duty requests: { action, ids, remarks }.
export const bulkGPAuth = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.AUTH_BULK,
    method: "POST",
    data: payload,
  });

// Mark several post meeting remarks reviews (task 21) as read: { task_ids }.
export const bulkGPReviewRead = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.REVIEW_READ_BULK,
    method: "POST",
    data: payload,
  });

/* Read-only view of the employee's own request (Outdoor Duty list > View). */
export const viewGPDetails = (id) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.GPData,
    method: "POST",
    data: { id, viewGp: true },
  });

/* Close the employee's post meeting remarks task, after the approver has read them. */
export const closePostRemarksTask = (id) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.SENDAUTHGPData,
    method: "POST",
    data: { ID: id, closePostTask: true },
  });

/* Close an approved outdoor without post meeting remarks (the meeting had no outcome); the manager is notified. */
export const closeOutdoorNoRemarks = (id) =>
  eportalRequest({
    url: EPORTAL_API.GATEPASS.SENDAUTHGPData,
    method: "POST",
    dedupe: true,
    data: { ID: id, closeNoRemarks: true },
  });

/* ---------- Reports > Outdoor Duty Report ---------- */

/* Requests in the filters { from, to, empCode, status, outType } that the user may see. */
export const getOutdoorDutyReport = (filters, { signal } = {}) =>
  eportalRequest({ url: EPORTAL_API.GATEPASS.REPORT, method: "POST", data: filters, signal });

/* One request with its whole flow (approval, post meeting remarks, review). */
export const getOutdoorDutyReportDetail = (id) =>
  eportalRequest({ url: EPORTAL_API.GATEPASS.REPORT, method: "POST", data: { id } });

/* Downloads the report for the same filters as an Excel file. */
export const exportOutdoorDutyReport = async (filters) => {
  // The server's { status, message } error arrives as a blob; read its message.
  const blobMessage = async (blob) => {
    try {
      return JSON.parse(await blob.text())?.message;
    } catch {
      return "";
    }
  };

  let response;
  try {
    response = await eportalAPI.post(EPORTAL_API.GATEPASS.REPORT_EXPORT, filters, { responseType: "blob" });
  } catch (error) {
    const data = error?.response?.data;
    const message = data instanceof Blob ? await blobMessage(data) : "";
    throw message ? new Error(message) : error;
  }

  if (response.data?.type?.includes("application/json")) {
    throw new Error((await blobMessage(response.data)) || "Unable to export the report.");
  }

  downloadFile(response, "Outdoor_Duty_Report.xlsx");
};
