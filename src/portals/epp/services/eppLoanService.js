import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll > Loans: employee loans of the login site's employees. */

// { canEdit, loans: [{code, label}], options: {employees, schemes, accounts, banks, payModes}, sizes }
export const getLoanSetup = () => eppRequest({ url: EPP_API.LOANS.SETUP, method: "GET" });

// A scheme's defaults: { interest, acct, cctr, cctrs }
export const getLoanScheme = (scheme) =>
  eppRequest({ url: EPP_API.LOANS.OPTIONS, method: "GET", params: { kind: "scheme", scheme } });

// An account's cost centers: [{value, label}]
export const getLoanCctrs = (acct) =>
  eppRequest({ url: EPP_API.LOANS.OPTIONS, method: "GET", params: { kind: "cctr", acct } });

// { code, status, empName, values, cctrs, document, changedOn, changedBy, openTask }
export const getLoan = (loanNo) => eppRequest({ url: EPP_API.LOANS.GET, method: "GET", params: { loanNo } });

// loanNo "" = add; document: File or null. Returns { loan, loans }.
export const saveLoan = (loanNo, values, document) => {
  const formData = new FormData();
  formData.append("loanNo", loanNo || "");
  Object.entries(values).forEach(([key, value]) => formData.append(key, value ?? ""));
  if (document) formData.append("document", document);
  return eppRequest({
    url: EPP_API.LOANS.SAVE,
    method: "POST",
    data: formData,
    headers: { "Content-Type": "multipart/form-data" },
  });
};

// Returns { loan, loans }.
export const sendLoan = (loanNo) => eppRequest({ url: EPP_API.LOANS.SEND, method: "POST", data: { loanNo } });

/* Opens the loan's document in a new tab (fetched with the login session). */
export const openLoanDocument = async (loanNo) => {
  // Opened before the request so the browser does not block it as a pop-up.
  const tab = window.open("", "_blank");
  try {
    const response = await eppAPI.get(EPP_API.LOANS.DOCUMENT, { params: { loanNo }, responseType: "blob" });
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
