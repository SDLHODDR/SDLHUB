import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* QA > Transaction > PDO Entry (old pdo_epp_edit.php). */

const P = EPP_API.PDO;
const save = (data) => eppRequest({ url: P.SAVE, method: "POST", data });

// { access, today, minDate, maxDate, sizes, options, pdos, pendingCount, pdo|null, chosen, can, docKinds, docs }
export const getPdo = (ref = "") => eppRequest({ url: P.GET, method: "GET", params: ref ? { ref } : {} });

// "year": the year's complaints; "pending": the open ones I hold
export const getPdoList = (list) => eppRequest({ url: P.GET, method: "GET", params: { list } });

// kind: item | mkt | mgr | cust -> [{ value, label, division? }]
export const searchPdo = (kind, q) => eppRequest({ url: P.GET, method: "GET", params: { lookup: kind, q } });

// A sales order's invoice: { invoiceNo, invoiceDate } | null
export const getPdoInvoice = (so) => eppRequest({ url: P.GET, method: "GET", params: { invoice: so } });

// action: save | send; step: the part held (entry, toQc, qc, toMkt, mkt, close)
export const savePdo = (action, ref, step, values) => save({ action, ref, step, ...values });

export const uploadPdoDoc = (ref, kind, file) =>
  eppRequest({
    url: P.UPLOAD_DOC,
    method: "POST",
    data: toFormData({ ref, kind }, { document: file }),
    headers: { "Content-Type": "multipart/form-data" },
  });
export const deletePdoDoc = (ref, docId) => save({ action: "deleteDoc", ref, docId });
export const openPdoDoc = (id) => openEppFile(P.DOCUMENT, { id });
