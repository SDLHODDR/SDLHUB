import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Tax Master > Tax Authority. */

// { authorities: [{ code, label, status }], options, sizes }
export const getTaxAuthoritySetup = () => eppRequest({ url: EPP_API.TAX_AUTHORITY.SETUP, method: "GET" });

// { code, status, changedOn, changedBy, values, cctr }
export const getTaxAuthority = (code) =>
  eppRequest({ url: EPP_API.TAX_AUTHORITY.GET, method: "GET", params: { code } });

// Cost centres of an account: [{ value, label }]
export const getTaxAuthorityCctrs = (acct) =>
  eppRequest({ url: EPP_API.TAX_AUTHORITY.CCTRS, method: "GET", params: { acct } });

// code "" = new authority. Returns { authority, authorities }; field errors in error.data.errors.
export const saveTaxAuthority = (code, values) =>
  eppRequest({ url: EPP_API.TAX_AUTHORITY.SAVE, method: "POST", data: { code, values } });
