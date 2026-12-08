import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll Process > Attendance Calculation. */

// { periods, sites, period }
export const getAttdCalcSetup = () => eppRequest({ url: EPP_API.ATTD_CALC.SETUP, method: "GET" });

// kind: "group" | "emp"; params: { period, site, grpFrom, grpTo }. Returns { options }.
export const getAttdCalcOptions = (kind, params) =>
  eppRequest({ url: EPP_API.ATTD_CALC.OPTIONS, method: "GET", params: { kind, ...params } });

// { period, site, grpFrom, grpTo, empFrom, empTo, consider: "Y" | "N" }
export const processAttdCalc = (data) => eppRequest({ url: EPP_API.ATTD_CALC.PROCESS, method: "POST", data });
