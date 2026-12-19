import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";
import { openEppPdf } from "./eppAllocOrderService";

/* QA > Transaction > QC Order (old qc_order.php). */

const Q = EPP_API.QC_ORDER;
const save = (data) => eppRequest({ url: Q.SAVE, method: "POST", data });

// { site, minDate, maxDate, today, sizes, orders, order|null, can, canDocs, lotEditable, pendingInterim, hasResults,
//   carriedFrom, specs, docs, interim }
export const getQcOrder = (no = "", fromTask = false) =>
  eppRequest({ url: Q.GET, method: "GET", params: { ...(no ? { no } : {}), ...(fromTask ? { task: 1 } : {}) } });

// The company's orders of a month (YYYY-MM)
export const getQcOrderMonth = (month) => eppRequest({ url: Q.GET, method: "GET", params: { month } });

// values: { relDate, lotNo, remarks, sampleQty, retQty, passedQty, results: { specCode: observation } }
export const saveQcOrder = (no, values) => save({ action: "save", no, ...values });
// Saves it, then sends it for authorization
export const sendQcOrder = (no, values) => save({ action: "send", no, ...values });
// Only the test remarks
export const saveQcOrderRemark = (no, remarks) => save({ action: "remark", no, remarks });

export const uploadQcOrderDoc = (no, file) =>
  eppRequest({
    url: Q.UPLOAD_DOC,
    method: "POST",
    data: toFormData({ no }, { document: file }),
    headers: { "Content-Type": "multipart/form-data" },
  });
export const deleteQcOrderDoc = (no, docId) => save({ action: "deleteDoc", no, docId });
export const openQcOrderDoc = (id) => openEppFile(Q.DOCUMENT, { id });

// The Certificate of Analysis of a completed order
export const printQcCoa = (no) => openEppPdf(Q.PRINT, { no });
