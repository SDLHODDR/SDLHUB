import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll > Monthly AD: an employee's allowances and deductions for single periods. */

// { canEdit, sites, periods, adCodes, types }
export const getMonthlyAdSetup = () => eppRequest({ url: EPP_API.MONTHLY_AD.SETUP, method: "GET" });

// [{ value, label }]: active employees paid at the site
export const getMonthlyAdEmployees = (site) =>
  eppRequest({ url: EPP_API.MONTHLY_AD.EMPLOYEES, method: "GET", params: { site } });

// { employee, rows, inProcess, unsent, openTask }
export const getMonthlyAd = (emp) => eppRequest({ url: EPP_API.MONTHLY_AD.GET, method: "GET", params: { emp } });

// row.id "" = add. The next three return the same as getMonthlyAd.
export const saveMonthlyAd = (emp, row) =>
  eppRequest({ url: EPP_API.MONTHLY_AD.SAVE, method: "POST", data: { emp, row } });

export const deleteMonthlyAd = (emp, id) =>
  eppRequest({ url: EPP_API.MONTHLY_AD.DELETE, method: "POST", data: { emp, id } });

export const sendMonthlyAd = (emp) => eppRequest({ url: EPP_API.MONTHLY_AD.SEND, method: "POST", data: { emp } });
