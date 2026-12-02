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
