import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > Change Dispatch Date. */

const D = EPP_API.DISP_DATE;

// { canEdit, sites, site, date, rows|null } ; with a site (Get Data): rows = its despatches without items
export const getDispDate = (site = "") => eppRequest({ url: D.GET, method: "GET", params: site ? { site } : {} });

// The ticked despatches get the new date -> { updated, date, rows }
export const saveDispDate = (site, ids) => eppRequest({ url: D.SAVE, method: "POST", data: { site, ids } });
