import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Masters > Report Scheduler (BCS_REPT_SCHEDULER): reports mailed on a schedule. */

// { list: [{ id, label, site, status, type }], sites, types, mailTypes, statuses, sizes, defaultSite }
export const getReptSchedulers = () => eppRequest({ url: EPP_API.REPT_SCHEDULER.LIST, method: "GET" });

// The full schedule for the form.
export const getReptScheduler = (id) =>
  eppRequest({ url: EPP_API.REPT_SCHEDULER.GET, method: "GET", params: { id } });

// No id = new schedule. Returns { schedule, list }.
export const saveReptScheduler = (form) =>
  eppRequest({ url: EPP_API.REPT_SCHEDULER.SAVE, method: "POST", data: form });
