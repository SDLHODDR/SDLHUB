import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll Process > Yearly Process. */

// { acctPeriods, itemGroups }
export const getYearlyProcessSetup = () => eppRequest({ url: EPP_API.YEARLY_PROCESS.SETUP, method: "GET" });
