import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Vendor masters: sends the whole record (all its tabs) for authorization, as one task. */

// kind: customer | supplier | transporter | bank | salesPerson  -> { record, list }
export const sendVendorAuth = (kind, code) =>
  eppRequest({ url: EPP_API.VENDOR_AUTH.SEND, method: "POST", data: { kind, code } });
