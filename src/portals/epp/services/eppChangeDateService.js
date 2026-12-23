import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > Change Dispatch Date / Change Order Date. kind: "desp" | "order". */

const D = EPP_API.CHANGE_DATE;

// { canEdit, sites, date, rows|null } ; with a site (Get Data): rows = its records that can be re-dated
export const getChangeDate = (kind, site = "") =>
  eppRequest({ url: D.GET, method: "GET", params: { kind, ...(site ? { site } : {}) } });

// The ticked records get the new date -> { updated, date, rows }
export const saveChangeDate = (kind, site, ids) =>
  eppRequest({ url: D.SAVE, method: "POST", data: { kind, site, ids } });
