import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

// Authorization tasks, rejected tasks and my transactions, by module and task type.
export const getEppTasks = () =>
  eppRequest({
    url: EPP_API.TASKS.SUMMARY,
    method: "GET",
    dedupe: true,
  });

// The tasks of one task type. kind: "auth" | "rejected" | "mine".
export const getEppTaskList = (kind, taskId) =>
  eppRequest({
    url: EPP_API.TASKS.LIST,
    method: "GET",
    params: { kind, task: taskId },
  });

// One task (user task id) for the approval screen: { id, group, proc, tranCode, description,
// status, createdByName, createdOn, authByName, authOn, remarks, canDecide }.
export const getEppTask = (id) => eppRequest({ url: EPP_API.TASKS.GET, method: "GET", params: { id } });

// decision "C" (authorize) | "X" (reject; remarks required). extra: what the screen also asks for. Returns the reloaded task.
export const decideEppTask = (id, decision, remarks, extra) =>
  eppRequest({ url: EPP_API.TASKS.DECIDE, method: "POST", data: { id, decision, remarks, ...(extra ? { extra } : {}) } });
