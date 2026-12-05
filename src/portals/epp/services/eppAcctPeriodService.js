import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > FinEnt Master > Account Period (BCS_ACCT_PERIOD and its months in BCS_PERIOD). */

// { list: [{ code, label, status }], sizes: { CODE, DOC_PREFIX }, statuses: [{ value, label }] }
export const getAcctPeriods = () => eppRequest({ url: EPP_API.ACCT_PERIOD.LIST, method: "GET" });

// { code, fromDate, toDate, docPrefix, status, changedOn, changedBy, months: [{ code, from, to }] }
export const getAcctPeriod = (code) => eppRequest({ url: EPP_API.ACCT_PERIOD.GET, method: "GET", params: { code } });

// New periods only. Returns { record, list }.
export const saveAcctPeriod = (values) => eppRequest({ url: EPP_API.ACCT_PERIOD.SAVE, method: "POST", data: values });
