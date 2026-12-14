import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Outstanding Remarks: customers' outstanding and a remark per customer. */

const O = EPP_API.OUTSTANDING_REMARK;

// Filters only: {} ; the list: { load: 1, asOn, cutoff, manager }
// -> { defaults: { cutoff, asOn }, managers, ownOnly, manager, loaded, asOn, cutoff, rows }
export const getOutstandingRemark = (params = {}) => eppRequest({ url: O.GET, method: "GET", params });

// remarks: { [custCode]: text } (changed ones) -> { loaded, asOn, cutoff, manager, rows }
export const saveOutstandingRemark = (asOn, cutoff, manager, remarks) =>
  eppRequest({ url: O.SAVE, method: "POST", data: { asOn, cutoff, manager, remarks } });

// -> { custCode, custName, rows: [{ balDate, remDate, empCode, empName, amount, remark }] }
export const getOutstandingRemarkLog = (cust) => eppRequest({ url: O.LOG, method: "GET", params: { cust } });
