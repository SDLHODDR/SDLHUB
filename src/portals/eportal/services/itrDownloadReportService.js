import { eportalRequest } from "../../../shared/services/request";
import { downloadFile } from "../../../shared/services/downloadFile";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* ==========================================
   GET ITR DOWNLOAD REPORT
========================================== */

export const getItrDownloadReport = (filters) =>
  eportalRequest({
    url: EPORTAL_API.ITR_DOWNLOAD_REPORT.GET_REPORT,
    method: "POST",
    data: filters,
    dedupe: true,
    fallback: {
      success: false,
      message: "Failed to fetch report",
      data: [],
      summary: {},
    },
  });

/* ==========================================
   EXPORT ITR DOWNLOAD REPORT
========================================== */

export const exportItrDownloadReport = async (filters) => {
  const response = await eportalRequest({
    url: EPORTAL_API.ITR_DOWNLOAD_REPORT.EXPORT_REPORT,
    method: "POST",
    data: filters,
    dedupe: true,
    responseType: "blob",
  });

  // No matching records: the backend answers with JSON instead of a file.
  const type = String(response?.headers?.["content-type"] || "");
  if (type.includes("application/json")) {
    try {
      return JSON.parse(await response.data.text());
    } catch {
      return { status: false, message: "Unable to export the report." };
    }
  }

  downloadFile(response, "ITR_Download_Report.xlsx");
  return { status: true, data: { action: "download" } };
};