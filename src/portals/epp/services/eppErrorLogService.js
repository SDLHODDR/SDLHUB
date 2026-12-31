import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/*
 * System > Reports > Error Logs > Application Error Logs: the errors EPP logged on a day (EPPLIVE error log).
 * { status, logDate (dd-Mon-yyyy), total, logs: [{ id, time, user, errorCode, message, file, line, sql }], message }
 */
export const getEppErrorLogs = (logDate) =>
  eppRequest({
    url: EPP_API.ERROR_LOG.GET,
    method: "POST",
    dedupe: true,
    data: { logDate },
  });
