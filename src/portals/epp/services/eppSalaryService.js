import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll > Salary Structure: an employee's allowances and deductions. */

// { canEdit, sites, adCodes, types }
export const getSalarySetup = () => eppRequest({ url: EPP_API.SALARY.SETUP, method: "GET" });

// [{ value, label }]: active employees paid at the site
export const getSalaryEmployees = (site) =>
  eppRequest({ url: EPP_API.SALARY.EMPLOYEES, method: "GET", params: { site } });

// { employee, rows, inProcess, unsent, openTask, allowances, deductions }
export const getSalary = (emp) => eppRequest({ url: EPP_API.SALARY.GET, method: "GET", params: { emp } });

// row.id "" = add. The next three return the same as getSalary.
export const saveSalary = (emp, row) => eppRequest({ url: EPP_API.SALARY.SAVE, method: "POST", data: { emp, row } });

export const deleteSalary = (emp, id) => eppRequest({ url: EPP_API.SALARY.DELETE, method: "POST", data: { emp, id } });

export const sendSalary = (emp) => eppRequest({ url: EPP_API.SALARY.SEND, method: "POST", data: { emp } });
