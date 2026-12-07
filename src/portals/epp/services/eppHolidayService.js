import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Masters > Holiday Calendar. */

// { canEdit, groups: [{ value, label }], types: [{ value, label }] }
export const getHolidaySetup = () => eppRequest({ url: EPP_API.HOLIDAY.SETUP, method: "GET" });

// { group, year, holidays: [{ id, date, type, descr, editable }] }
export const getHolidays = (group, year) =>
  eppRequest({ url: EPP_API.HOLIDAY.GET, method: "GET", params: { group, year } });

// { groups: [codes], dates: ["YYYY-MM-DD"], HOL_TYPE, DESCR }
export const saveHolidays = (data) => eppRequest({ url: EPP_API.HOLIDAY.SAVE, method: "POST", data });

// action "edit" (with DESCR) | "delete". Returns the group's year (as getHolidays).
export const updateHoliday = (id, action, DESCR = "") =>
  eppRequest({ url: EPP_API.HOLIDAY.UPDATE, method: "POST", data: { id, action, DESCR } });
