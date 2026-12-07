import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Employee Master > Employee: HR's details (read-only) and the EPP Other Info. */

// { canEdit, employees: [{ code, label, status }], options, sizes }
export const getEmployeeSetup = () => eppRequest({ url: EPP_API.EMPLOYEE.SETUP, method: "GET" });

// { code, status, name, openTask, info (Basic Info display values), basic (Other Info) }
export const getEmployee = (code) => eppRequest({ url: EPP_API.EMPLOYEE.GET, method: "GET", params: { code } });

// Other Info. taskId: the employee task it was opened from (if any). Returns the employee.
export const saveEmployee = (code, row, taskId = "") =>
  eppRequest({ url: EPP_API.EMPLOYEE.SAVE, method: "POST", data: { code, taskId, row } });
