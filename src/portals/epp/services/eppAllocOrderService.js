import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Allocation Order. */

const A = EPP_API.ALLOC_ORDER;

// { canEdit, canIssue, site, today, itemSeries, customers, orders, sizes, dlvAddrs, order|null, lines, issues, sfm }
export const getAllocOrder = (id = "", taskId = "") =>
  eppRequest({ url: A.GET, method: "GET", params: { id, ...(taskId ? { task: taskId } : {}) } });

// The site's orders of a month (YYYY-MM) -> [{ id, date, itemSer, customer, remarks, lines, ordered, issued, madeBy, status, statusText }]
export const getAllocOrderMonth = (month) => eppRequest({ url: A.MONTH, method: "GET", params: { month } });

// A customer's delivery addresses -> [{ value, label }]
export const getAllocOrderAddrs = (cust) =>
  eppRequest({ url: A.OPTIONS, method: "GET", params: { kind: "addr", cust } });

// A New order's line choices -> { employees, items }
export const getAllocOrderLineOptions = (id) =>
  eppRequest({ url: A.OPTIONS, method: "GET", params: { kind: "line", id } });

// The employee's address on the order -> { address }
export const getAllocOrderEmpAddr = (id, emp) =>
  eppRequest({ url: A.OPTIONS, method: "GET", params: { kind: "empAddr", id, emp } });

// From the task: the item's lots / bins with stock today -> { unit, lots, lines }
export const getAllocOrderStock = (id, taskId, item) =>
  eppRequest({ url: A.OPTIONS, method: "GET", params: { kind: "stock", id, task: taskId, item } });

// { id?, itemSer, custCode, dlvAddrId, remarks, gift } -> { order, lines, issues, sfm, dlvAddrs }
export const saveAllocOrder = (header) => eppRequest({ url: A.SAVE, method: "POST", data: header });

// { id, empCode, itemCode, quantity, remarks, lrNo, lrDate, address } -> { order, lines, issues, sfm }
export const saveAllocOrderLine = (line) => eppRequest({ url: A.SAVE_LINE, method: "POST", data: line });

// CSV of lines -> { order, lines, issues, sfm }; a bad file's errors come back as data.rows [{ row, message }]
export const uploadAllocOrder = (id, file) => {
  const formData = new FormData();
  formData.append("id", id);
  formData.append("file", file);
  return eppRequest({
    url: A.UPLOAD,
    method: "POST",
    data: formData,
    headers: { "Content-Type": "multipart/form-data" },
  });
};

// action: deleteLine { lineId } | send
export const allocOrderAction = (action, id, extra = {}) =>
  eppRequest({ url: A.ACTION, method: "POST", data: { action, id, ...extra } });

// From the task. action: allocate { itemCode, lot, bin, lines: [{ lineId, quantity }] } | deletePending { lineId } |
// confirm | close { remarks } -> { order, lines, issues, sfm, task, issueId, sfmWarning }
export const allocOrderIssue = (action, id, taskId, extra = {}) =>
  eppRequest({ url: A.ISSUE, method: "POST", data: { action, id, taskId, ...extra } });

/* Opens a PDF endpoint in a new tab; a JSON error becomes the thrown error's message. */
export const openEppPdf = async (url, params) => {
  // Opened before the request so the browser does not block it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const response = await eppAPI.get(url, { params, responseType: "blob" });
    if (response.data?.type?.includes("application/json")) {
      const body = JSON.parse(await response.data.text());
      throw new Error(body?.message || "Unable to print.");
    }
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

/*
 * Downloads a file (e.g. an Excel export) from the EPP API: saved under the server's file name, else `name`.
 * An error the server sends as JSON is thrown with its message.
 */
export const downloadEppFile = async (url, params, name = "download") => {
  try {
    const response = await eppAPI.get(url, { params, responseType: "blob" });
    if (response.data?.type?.includes("application/json")) {
      const body = JSON.parse(await response.data.text());
      throw new Error(body?.message || "Unable to download.");
    }
    const given = /filename="?([^";]+)"?/i.exec(response.headers?.["content-disposition"] || "")?.[1];
    const objectUrl = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = given || name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (error) {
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

/* Opens an issue's print (kind: letter | address) in a new tab. */
export const printAllocIssue = (issueId, kind = "letter") => openEppPdf(A.PRINT, { issueId, kind });

/* Stores > Transaction > Allocation Issue (prints with printAllocIssue). */

// { issues: [{ value, label }], issue|null, lines }
export const getAllocIssue = (id = "") => eppRequest({ url: EPP_API.ALLOC_ISSUE.GET, method: "GET", params: { id } });

// The site's issues of a month (YYYY-MM) -> [{ id, orderId, date, itemSer, customer, remarks, refNo, qty, amount, madeBy }]
export const getAllocIssueMonth = (month) =>
  eppRequest({ url: EPP_API.ALLOC_ISSUE.MONTH, method: "GET", params: { month } });
