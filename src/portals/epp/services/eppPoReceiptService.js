import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { EPP_API } from "../config/eppApiConfig";

/* Purchase > Transaction > Purchase Receipt (GRN). */

const R = EPP_API.PO_RECEIPT;

// { canEdit, site, year, today, orders, receipts, currencies, analCodes, analSeries, defaults, sizes, receipt|null, items, docs }
export const getPoReceipt = (id = "", fromTask = false) =>
  eppRequest({ url: R.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// [{ tranId, date, poNo, supplier, dcNo, amount, taxAmt, total, status, statusText }]
export const getPoRcpMonth = (month) => eppRequest({ url: R.MONTH, method: "GET", params: { month } });

const multipart = (url, values, file) => {
  const formData = new FormData();
  Object.entries(values).forEach(([key, value]) => formData.append(key, value ?? ""));
  if (file) formData.append("document", file);
  return eppRequest({ url, method: "POST", data: formData, headers: { "Content-Type": "multipart/form-data" } });
};

// header values (+ tranId to update); invoice: File or null -> { receipt, items, docs }
export const savePoReceipt = (values, invoice) => multipart(R.SAVE, values, invoice);

// lots: [{ lineId, quantity, batchNo, mfgDate, expDate, noArt, freight, remarks }]
export const savePoReceiptLines = (tranId, lots) =>
  eppRequest({ url: R.SAVE_LINES, method: "POST", data: { tranId, lots } });

// action: send | deleteDoc { docId }
export const poReceiptAction = (action, tranId, extra = {}) =>
  eppRequest({ url: R.ACTION, method: "POST", data: { action, tranId, ...extra } });

export const uploadPoReceiptDoc = (tranId, file) => multipart(R.UPLOAD_DOC, { tranId }, file);

/* Opens a receipt document in a new tab (fetched with the login session). */
export const openPoReceiptDoc = async (id) => {
  const tab = window.open("", "_blank"); // before the request, so it isn't blocked as a pop-up
  try {
    const response = await eppAPI.get(R.DOCUMENT, { params: { id }, responseType: "blob" });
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
