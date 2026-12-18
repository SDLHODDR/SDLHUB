import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Transaction > Adhoc Issue Request (old adhoc_issue_req.php). */

const C = EPP_API.ADHOC_REQ;
const get = (params) => eppRequest({ url: C.GET, method: "GET", params });
const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// { canEdit, newDate, minDate, maxDate, orders, requests, remarksMax, request|null, operations, lines }
export const getAdhocReq = (id = "", fromTask = false) =>
  get({ ...(id ? { id } : {}), ...(fromTask ? { task: 1 } : {}) });

// The company's active items matching q -> [{ value, label, unit }]
export const searchAdhocItems = (q) => get({ items: 1, q });

// The site's requests of a month (YYYY-MM)
export const getAdhocReqMonth = (month) => get({ month });

// { id?, workOrder, remarks } -> the request
export const saveAdhocReq = (payload) => save({ action: "save", ...payload });
export const addAdhocItem = (id, { operation, itemCode, quantity }) =>
  save({ action: "addItem", id, operation, itemCode, quantity });
export const deleteAdhocItem = (id, lineId) => save({ action: "deleteItem", id, lineId });
export const sendAdhocReq = (id) => save({ action: "send", id });
