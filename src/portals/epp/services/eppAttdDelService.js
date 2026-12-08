import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll > Delete Attd-Payroll: a period's attendance, payroll and arrears of employees. */

// { periods }
export const getAttdDelSetup = () => eppRequest({ url: EPP_API.ATTD_DEL.SETUP, method: "GET" });

// { period, rows: [{code, name, site, procGroup, department, attendance, payroll, arrears, voucher}] }
export const getAttdDel = (period) => eppRequest({ url: EPP_API.ATTD_DEL.GET, method: "GET", params: { period } });

// emps: [emp code]. Returns the same as getAttdDel.
export const deleteAttdDel = (period, emps) =>
  eppRequest({ url: EPP_API.ATTD_DEL.DELETE, method: "POST", data: { period, emps } });
