import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Payroll > Upload Month AD File: one AD code's amounts for a period, from a CSV file. */

// { periods, adCodes, maxRows }
export const getMonthAdSetup = () => eppRequest({ url: EPP_API.MONTH_AD.SETUP, method: "GET" });

// Reads the file without saving: { period, adCode, rows: [{line, code, typed, name, amount, ok, message, current}] }
export const previewMonthAd = (period, adCode, file) => {
  const formData = new FormData();
  formData.append("period", period);
  formData.append("adCode", adCode);
  formData.append("file", file);
  return eppRequest({
    url: EPP_API.MONTH_AD.PREVIEW,
    method: "POST",
    data: formData,
    headers: { "Content-Type": "multipart/form-data" },
  });
};

// rows: [{code, amount}]. Returns { saved }.
export const processMonthAd = (period, adCode, rows) =>
  eppRequest({ url: EPP_API.MONTH_AD.PROCESS, method: "POST", data: { period, adCode, rows } });

// Amounts already saved: { period, adCode, rows: [{code, name, amount, confirmed, changedOn, changedBy}] }
export const getMonthAdSaved = (period, adCode) =>
  eppRequest({ url: EPP_API.MONTH_AD.SAVED, method: "GET", params: { period, adCode } });
