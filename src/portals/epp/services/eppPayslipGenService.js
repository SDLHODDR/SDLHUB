import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll Process > Generate Payslip. */

// { periods, sites, period, mailOn }
export const getPayslipGenSetup = () => eppRequest({ url: EPP_API.PAYSLIP_GEN.SETUP, method: "GET" });

// { options }
export const getPayslipGenGroups = (site, period) =>
  eppRequest({ url: EPP_API.PAYSLIP_GEN.GROUPS, method: "GET", params: { site, period } });

// scope: { site, period, grpFrom, grpTo }. Returns { rows: [{code, name, group, groupLabel, file, size, mailed}] }.
export const getPayslipGenFiles = (scope) =>
  eppRequest({ url: EPP_API.PAYSLIP_GEN.FILES, method: "GET", params: scope });

// Returns { made, rows }.
export const generatePayslips = (scope) =>
  eppRequest({ url: EPP_API.PAYSLIP_GEN.GENERATE, method: "POST", data: scope });

// Returns { queued, noEmail, rows }.
export const sendPayslipMail = (scope) => eppRequest({ url: EPP_API.PAYSLIP_GEN.MAIL, method: "POST", data: scope });

/* Opens a generated payslip in a new tab (fetched with the login session). */
export const openPayslipFile = async (period, file) => {
  // Opened before the request so the browser does not block it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const response = await eppAPI.get(EPP_API.PAYSLIP_GEN.VIEW, { params: { period, file }, responseType: "blob" });
    const objectUrl = URL.createObjectURL(response.data);
    if (tab) tab.location.href = objectUrl;
    else window.open(objectUrl, "_blank");
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (error) {
    tab?.close();
    const blob = error?.response?.data;
    if (blob instanceof Blob) {
      try {
        const body = JSON.parse(await blob.text());
        if (body?.message) error.message = body.message;
      } catch {
        // not JSON: keep the original error
      }
    }
    throw error;
  }
};
