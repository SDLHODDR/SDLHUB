import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll Process > Salary Calculation. */

// { months, arrearMonths, sites, types }
export const getSalCalcSetup = () => eppRequest({ url: EPP_API.SAL_CALC.SETUP, method: "GET" });

// kind: "group" | "emp"; params: { period (Month To), site, grpFrom, grpTo }. Returns { options }.
export const getSalCalcOptions = (kind, params) =>
  eppRequest({ url: EPP_API.SAL_CALC.OPTIONS, method: "GET", params: { kind, ...params } });

// { site, procDate, type, monthFrom, monthTo, grpFrom, grpTo, empFrom, empTo, arrearMonth }. Returns { job }.
export const processSalCalc = (data) => eppRequest({ url: EPP_API.SAL_CALC.PROCESS, method: "POST", data });
