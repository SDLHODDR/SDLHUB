import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Masters > Emp. Shifts Rota. */

// { canEdit, groups, shifts: [{ value, label, time }], maxDays }
export const getShiftRotaSetup = () => eppRequest({ url: EPP_API.SHIFT_ROTA.SETUP, method: "GET" });

// { from, to, groups } -> { from, to, dates, groups, employees: [{ code, name, group, previous, days }] }
export const getShiftRota = (filters) => eppRequest({ url: EPP_API.SHIFT_ROTA.GET, method: "POST", data: filters });

// cells: [{ emp, date, shift ("" = not assigned) }] -> the rota reloaded
export const saveShiftRota = (filters, cells) =>
  eppRequest({ url: EPP_API.SHIFT_ROTA.SAVE, method: "POST", data: { ...filters, cells } });
