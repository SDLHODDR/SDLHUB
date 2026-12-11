import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Vendor masters: the "Last Update" popup. */

// kind: customer | supplier | transporter | bank | salesPerson
// -> { group, tabs: [{ table, description, limited, rows: [{ on, by, column, oldValue, newValue, operation }] }] }
export const getVendorAuditLog = (kind, code) =>
  eppRequest({ url: EPP_API.VENDOR_AUDIT.GET, method: "GET", params: { kind, code } });
