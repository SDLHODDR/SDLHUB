import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Vendor Master > Sales Person. Every save sends the sales person for authorization. */

// { canEdit, salesPersons: [{ code, label, status }], options, sizes }
export const getSalesPersonSetup = () => eppRequest({ url: EPP_API.SALES_PERSON.SETUP, method: "GET" });

// { code, status, openTask, basic (SITE_CODE: [sites]), cctrAp, cctrAdv, ... }
export const getSalesPerson = (code) => eppRequest({ url: EPP_API.SALES_PERSON.GET, method: "GET", params: { code } });

// Cost centres of an account.
export const getSalesPersonCctrs = (acct) =>
  eppRequest({ url: EPP_API.SALES_PERSON.OPTIONS, method: "GET", params: { kind: "cctr", acct } });

// code "" = new. Returns { salesPerson, salesPersons }.
export const saveSalesPerson = (code, row) =>
  eppRequest({ url: EPP_API.SALES_PERSON.SAVE, method: "POST", data: { code, row } });
