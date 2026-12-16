import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Transaction > Work Order Issue. */

const W = EPP_API.WO_ISSUE;
const get = (params) => eppRequest({ url: W.GET, method: "GET", params });

// { site, newDate, minDate, maxDate, remarksMax, pending: [{ value: task id, label }], issues: [{ value, label }] }
export const getWoIssueSetup = () => get({});

// An operation to issue (its "iss_wo" task); date: Get Data, the lots with stock on it.
// -> { canEdit, taskId, taskOpen, order, issue|null, items|null, newDate, minDate, maxDate, remarksMax }
export const getWoIssueTask = (task, date = "") => get({ task, ...(date ? { date } : {}) });

// One issue; fromTask: opened from its "mat_wo" task -> the same
export const getWoIssue = (id, fromTask = false) => get({ id, ...(fromTask ? { auth: 1 } : {}) });

// The site's issues of a month (YYYY-MM)
export const getWoIssueMonth = (month) => get({ month });

// { taskId, date, remarks, lots: [{ key, quantity }], send? } -> as getWoIssueTask, without the dates
export const saveWoIssue = (payload) => eppRequest({ url: W.SAVE, method: "POST", data: payload });
