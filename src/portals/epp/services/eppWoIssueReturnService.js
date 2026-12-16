import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Transaction > WO Issue Return. */

const W = EPP_API.WO_ISSUE_RETURN;
const get = (params) => eppRequest({ url: W.GET, method: "GET", params });

// { site, newDate, remarksMax, orders: [{ value, label }], returns: [{ value, label }] }
export const getWoReturnSetup = () => get({});

// A new return of a work order: the lots issued to it -> { canEdit, order, ret: null, items, newDate, remarksMax }
export const getWoReturnOrder = (order) => get({ order });

// One return; fromTask: opened from its "mat_wo_ret" task -> the same, with ret
export const getWoReturn = (id, fromTask = false) => get({ id, ...(fromTask ? { auth: 1 } : {}) });

// The site's returns of a month (YYYY-MM)
export const getWoReturnMonth = (month) => get({ month });

// { id, workOrder, remarks, lots: [{ key, quantity }], send? } -> the saved return
export const saveWoReturn = (payload) => eppRequest({ url: W.SAVE, method: "POST", data: payload });
