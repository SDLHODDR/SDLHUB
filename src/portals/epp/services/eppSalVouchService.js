import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll Process > Salary Voucher. */

// { months, sites, types, period }
export const getSalVouchSetup = () => eppRequest({ url: EPP_API.SAL_VOUCH.SETUP, method: "GET" });

// kind: "group" | "emp"; params: { period (Period To), site, grpFrom, grpTo }. Returns { options }.
export const getSalVouchOptions = (kind, params) =>
  eppRequest({ url: EPP_API.SAL_VOUCH.OPTIONS, method: "GET", params: { kind, ...params } });

// { site, procDate, type, monthFrom, monthTo, grpFrom, grpTo, empFrom, empTo }.
// Returns { vouchers: [{tranId, date, type, code, name}] }.
export const processSalVouch = (data) => eppRequest({ url: EPP_API.SAL_VOUCH.PROCESS, method: "POST", data });
