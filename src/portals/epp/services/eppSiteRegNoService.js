import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > FinEnt Master > Site Reg No. (BCS_SITE_REGNO): the sites' registration numbers. */

// { rows, sites: [{ value, label, finEntity, active }], companies, refCodes, sizes }
export const getSiteRegNos = () => eppRequest({ url: EPP_API.SITE_REGNO.GET, method: "GET" });

// No id = new. Returns the page data plus { saved: id }.
export const saveSiteRegNo = (values) => eppRequest({ url: EPP_API.SITE_REGNO.SAVE, method: "POST", data: values });
