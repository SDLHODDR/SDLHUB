import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll > PF Calculation: an employee's PF ledger (openings, months, withdrawals). */

// { sites }
export const getPfSetup = () => eppRequest({ url: EPP_API.PF.SETUP, method: "GET" });

// [{ value, label }]
export const getPfEmployees = (site) => eppRequest({ url: EPP_API.PF.EMPLOYEES, method: "GET", params: { site } });

// { employee, hasOpening, rows, totals, lastMonth, monthRows, uptoOptions, upto }
export const getPf = (emp) => eppRequest({ url: EPP_API.PF.GET, method: "GET", params: { emp } });

// kind: "opening" | "adjust" | "month"; id for adjust / an existing month.
export const getPfEntry = (emp, kind, id = "") =>
  eppRequest({ url: EPP_API.PF.ENTRY, method: "GET", params: { emp, kind, id } });

// Returns the ledger (as getPf).
export const savePfEntry = (emp, kind, values) =>
  eppRequest({ url: EPP_API.PF.SAVE_ENTRY, method: "POST", data: { emp, kind, ...values } });

// mode: "calculate" | "recalculate"; upto: YYYYMM. Returns the ledger.
export const calculatePf = (emp, mode, upto) =>
  eppRequest({ url: EPP_API.PF.CALCULATE, method: "POST", data: { emp, mode, upto } });
