import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Masters > It Return Setup. */

// { canEdit, years, sections, subSections, rows: [{ id, FY, section, SUB_SECTION, head, LIMIT }] }
export const getItSetup = () => eppRequest({ url: EPP_API.IT_SETUP.GET, method: "GET" });

// Heads not yet set up for the year + section: [{ value, label }]
export const getItHeads = (fy, section) =>
  eppRequest({ url: EPP_API.IT_SETUP.HEADS, method: "GET", params: { fy, section } });

// { FY, SECTION, SUB_SECTION, heads: [ids] } -> { rows }
export const saveItSetup = (data) => eppRequest({ url: EPP_API.IT_SETUP.SAVE, method: "POST", data });

// limits = { id: value } -> { rows }
export const saveItLimits = (limits) => eppRequest({ url: EPP_API.IT_SETUP.LIMITS, method: "POST", data: { limits } });
