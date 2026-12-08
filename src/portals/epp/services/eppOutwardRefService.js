import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Outward Reference: reference numbers for letters going out. Dates are ISO. */

const R = EPP_API.OUTWARD_REF;

// { today, site, fyFrom, fyTo, depts: [{ value, label, short }], types, modes, docTypes, docMaxFiles, docMaxMb, docMaxTotalMb, listDays }
export const getOutwardRefOptions = () =>
  eppRequest({ url: R.OPTIONS, method: "GET" });

// "From" choices of a department -> { emps: [{ value, label }] }
export const getOutwardRefEmps = (dept) =>
  eppRequest({ url: R.EMPS, method: "GET", params: { dept } });

// { from, to, rows: [record] }
export const getOutwardRefList = (from, to) =>
  eppRequest({ url: R.LIST, method: "GET", params: { from, to } });

// fields (see saveOutwardRef.php), documents File[] -> { record }
export const saveOutwardRef = (fields, documents = []) => {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) =>
    formData.append(key, value ?? ""),
  );
  documents.forEach((file) => formData.append("documents[]", file));
  return eppRequest({
    url: R.SAVE,
    method: "POST",
    data: formData,
    headers: { "Content-Type": "multipart/form-data" },
  });
};

// -> { record } with the remaining documents
export const deleteOutwardRefDoc = (docId) =>
  eppRequest({ url: R.DELETE_DOC, method: "POST", data: { id: docId } });

/* Opens a document in a new tab (fetched with the login session). */
export const openOutwardRefDocument = async (docId) => {
  const tab = window.open("", "_blank");
  try {
    const response = await eppAPI.get(R.DOCUMENT, {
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
