import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Vendor Master > Transporter. Every save sends the transporter for authorization. */

// { canEdit, transporters: [{ code, label, status }], options, sizes }
export const getTransporterSetup = () => eppRequest({ url: EPP_API.TRANSPORTER.SETUP, method: "GET" });

// { code, status, openTask, basic (SITE_CODE: [sites]), cctrAp, cctrAdv, ... }
export const getTransporter = (code) => eppRequest({ url: EPP_API.TRANSPORTER.GET, method: "GET", params: { code } });

// Cost centres of an account.
export const getTransporterCctrs = (acct) =>
  eppRequest({ url: EPP_API.TRANSPORTER.OPTIONS, method: "GET", params: { kind: "cctr", acct } });

// code "" = new. Returns { transporter, transporters }.
export const saveTransporter = (code, row) =>
  eppRequest({ url: EPP_API.TRANSPORTER.SAVE, method: "POST", data: { code, row } });
