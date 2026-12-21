import { eportalRequest } from "../../../shared/services/request";
import { downloadFile } from "../../../shared/services/downloadFile";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Reports > User Login Report (read only). */

/* { apps: [{ value, label }], defaultApp, statuses: [{ value, label }], maxDays } */
export const getLoginReportOptions = () =>
  eportalRequest({ url: EPORTAL_API.LOGS.LOGIN_REPORT, method: "GET", params: { options: 1 } });

/* filters: { from, to (YYYY-MM-DD), app (ID | ALL), status (ALL | Y | FAILED | O | R), emp (code or name) } */
export const getLoginReport = (filters, signal) =>
  eportalRequest({ url: EPORTAL_API.LOGS.LOGIN_REPORT, method: "GET", params: filters, signal });

export const exportLoginReport = async (filters) => {
  const response = await eportalRequest({
    url: EPORTAL_API.LOGS.LOGIN_REPORT,
    method: "GET",
    params: { ...filters, export: 1 },
    responseType: "blob",
  });
  downloadFile(response, `Login_Report_${filters.from}_to_${filters.to}.xlsx`);
};

/* Who is logged in now: { asOf, idleMinutes, count, activeNow, byPortal, portals, hasDevices, users } */
export const getOnlineUsers = (signal) =>
  eportalRequest({ url: EPORTAL_API.LOGS.LOGIN_REPORT, method: "GET", params: { online: 1 }, signal });
