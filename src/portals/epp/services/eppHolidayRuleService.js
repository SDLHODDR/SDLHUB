import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Masters > Holiday Rules. */

// { canEdit, years, groups, rules: [{ id, HOL_YEAR, HOL_GRP, groupName, DESCR (HTML), text }] }
export const getHolidayRuleSetup = () => eppRequest({ url: EPP_API.HOLIDAY_RULES.SETUP, method: "GET" });

// row = { id ("" = add), HOL_YEAR, groups: [codes], DESCR }. Returns { rules }.
export const saveHolidayRule = (row) => eppRequest({ url: EPP_API.HOLIDAY_RULES.SAVE, method: "POST", data: { row } });

export const deleteHolidayRule = (id) =>
  eppRequest({ url: EPP_API.HOLIDAY_RULES.DELETE, method: "POST", data: { id } });
