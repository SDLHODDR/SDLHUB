import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Payroll Voucher Reversal. */

const P = EPP_API.PAYROLL_REV;

// { vouchers: [{value, label}], record: {...} | null, canEdit }
export const getPayrollRev = (id = "") => eppRequest({ url: P.GET, method: "GET", params: { id } });

// -> the voucher reloaded
export const sendPayrollRev = (id) => eppRequest({ url: P.SEND, method: "POST", data: { id } });
