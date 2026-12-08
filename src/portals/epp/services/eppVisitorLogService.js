import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Visitor Log. Dates are ISO (YYYY-MM-DD), times 24-hour HH:MM. */

const V = EPP_API.VISITOR_LOG;

// { site, today, date, rows, dates, meetOptions (setup only) }
export const getVisitorLog = ({ date, setup } = {}) =>
  eppRequest({ url: V.GET, method: "GET", params: { ...(date ? { date } : {}), ...(setup ? { setup: 1 } : {}) } });

// { id, date, inTime, outTime, visitorName, compName, contactNo, meetTo, purpose } -> { date, rows, dates, saved }
export const saveVisitorLog = (data) => eppRequest({ url: V.SAVE, method: "POST", data });

// { id, inTime, outTime } or { id, clear: true } -> { date, rows, dates }
export const saveVisitorOut = (data) => eppRequest({ url: V.OUT, method: "POST", data });
