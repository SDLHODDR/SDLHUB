import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Outward: letters and couriers sent, with documents and receipts. Dates are ISO. */

const O = EPP_API.OUTWARD;

// { today, site, modes, thrus, depts, emps, statuses, docTypes, docMaxFiles, docMaxMb, listDays }
export const getOutwardOptions = () =>
  eppRequest({ url: O.OPTIONS, method: "GET" });

// Unused reference numbers matching q -> { refs: [{ value, label, dept, from, to, place, remarks }], limit }
export const getOutwardRefs = (q) =>
  eppRequest({ url: O.REFS, method: "GET", params: { q } });

// { from, to, emp, rows: [record] }
export const getOutwardList = (from, to, emp) =>
  eppRequest({ url: O.LIST, method: "GET", params: { from, to, emp } });

// { from, to, thru, withReceipt, rows: [record] }
export const getOutwardReceipts = (from, to, thru, withReceipt) =>
  eppRequest({
    url: O.RECEIPTS,
    method: "GET",
    params: { from, to, thru, withReceipt: withReceipt ? "Y" : "" },
  });

// fields (see saveOutward.php), documents File[] -> { record }
export const saveOutward = (fields, documents = []) => {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) =>
    formData.append(key, value ?? ""),
  );
  documents.forEach((file) => formData.append("documents[]", file));
  return eppRequest({
    url: O.SAVE,
    method: "POST",
    data: formData,
    headers: { "Content-Type": "multipart/form-data" },
  });
};

// rows [{ id, dlvStatus, receiptNo }] -> { rows: [record] }
export const saveOutwardReceipts = (rows) =>
  eppRequest({ url: O.SAVE_RECEIPTS, method: "POST", data: { rows } });

export const deleteOutward = (id) =>
  eppRequest({ url: O.DELETE, method: "POST", data: { id } });

// -> { record } with the remaining documents
export const deleteOutwardDoc = (docId) =>
  eppRequest({ url: O.DELETE_DOC, method: "POST", data: { id: docId } });

/* Opens a document in a new tab (fetched with the login session). */
export const openOutwardDocument = async (docId) => {
  // Opened before the request so the browser does not block it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const response = await eppAPI.get(O.DOCUMENT, {
      params: { id: docId },
      responseType: "blob",
    });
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
