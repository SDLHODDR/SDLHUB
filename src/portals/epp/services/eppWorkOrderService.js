import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Production > Transaction > Work Order, Work Order (Pkg). type: F manufacturing, P packing. */

const W = EPP_API.WORK_ORDER;
const get = (params) => eppRequest({ url: W.GET, method: "GET", params });

// { canEdit, site, newDate, minDate, maxDate, boms, orders, order|null, bom|null, lines }
export const getWorkOrder = (type, no = "", fromTask = false) =>
  get({ type, ...(no ? { no } : {}), ...(fromTask ? { task: 1 } : {}) });

// A BOM for the form -> { bom: { bomCode, descr, itemName, batchQty, unit, shelfLife, operations, blocked } }
export const getWorkOrderBom = (type, bom) => get({ type, bom });

// Get Data: { bomCode, operation, date, quantity } -> { bom, lines }
export const getWorkOrderMaterials = (type, { bomCode, operation, date, quantity }) =>
  get({ type, bom: bomCode, operation, date, quantity });

// The site's orders of a month (YYYY-MM)
export const getWorkOrderMonth = (type, month) => get({ type, month });

// { type, bomCode, operation, date, quantity } -> { order, bom, lines }
export const createWorkOrder = (payload) => eppRequest({ url: W.CREATE, method: "POST", data: payload });

// The order's material list, in a new tab.
export const printWorkOrder = (type, no) => openEppPdf(W.PRINT, { type, no });
