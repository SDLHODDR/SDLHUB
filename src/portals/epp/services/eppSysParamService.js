import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/*
 * System > Masters > System Params (BCS_SYS_PARAMS): settings the EPP code reads by key.
 * Rows have no ID, so each is identified by `rid` (its ROWID).
 */

// { rows: [{ rid, key, description, value, site, status }], sites, statuses, sizes }
export const getSysParams = () => eppRequest({ url: EPP_API.SYS_PARAMS.GET, method: "GET" });

// No rid = new parameter (the key is set only then). Returns the page data plus { saved: rid }.
export const saveSysParam = ({ rid, key, description, value, site, status }) =>
  eppRequest({
    url: EPP_API.SYS_PARAMS.SAVE,
    method: "POST",
    data: { rid: rid || "", key, description, value, site: site || "", status },
  });
