import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Data Process > Task Transfer: move an employee's pending tasks to others. */

// { portals: [{ value, label }], employees: { E: [...], M: [...] }, active: [{ value, label }] }
export const getTaskTransferSetup = () => eppRequest({ url: EPP_API.TASK_TRANSFER.SETUP, method: "GET" });

// { tasks: [{ id, module, task, date, tranCode, descr, remarks, createdBy }] }
export const getTaskTransferTasks = (portal, emp) =>
  eppRequest({ url: EPP_API.TASK_TRANSFER.TASKS, method: "GET", params: { portal, emp } });

// transfers: { taskId: empCode }. Returns { moved, employees, tasks }; per-task errors in error.data.errors.
export const saveTaskTransfer = (portal, from, transfers) =>
  eppRequest({ url: EPP_API.TASK_TRANSFER.SAVE, method: "POST", data: { portal, from, transfers } });
