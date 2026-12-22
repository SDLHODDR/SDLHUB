import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > Bluedart Remittance. */

const B = EPP_API.BLUEDART_REMIT;

// { canEdit, rows, reupload }
export const getBluedartRemit = () => eppRequest({ url: B.GET, method: "GET" });

// The CSV file's text -> { result {rows, saved, duplicates, reupload, skippedHeader}, rows, reupload }
export const uploadBluedartRemit = (fileName, csv) =>
  eppRequest({ url: B.ACTION, method: "POST", data: { action: "upload", fileName, csv } });

/* Sales > Transaction > Shiprocket Remittance. */

const S = EPP_API.SHIPROCKET_REMIT;

// No kind: { canUpload, from, to, utrs }; kind "utrs" (from, to): [{value, label}]; kind "rows" (from, to, utr?): the report.
export const getShiprocketRemit = (kind, params = {}) =>
  eppRequest({ url: S.GET, method: "GET", params: kind ? { kind, ...params } : {} });

// Administrators only: the CSV file's text -> { rows, saved, crfIds, skipped [{line, reason}] }
export const uploadShiprocketRemit = (fileName, csv) =>
  eppRequest({ url: S.ACTION, method: "POST", data: { action: "upload", fileName, csv } });

/* Sales > Transaction > CCAvenue Remittance. */

const C = EPP_API.CCAVENUE_REMIT;

// { canEdit, rows, reupload }
export const getCcavenueRemit = () => eppRequest({ url: C.GET, method: "GET" });

// The CSV file's text -> { result {rows, saved, duplicates, reupload, notFound, skippedHeader}, rows, reupload }
export const uploadCcavenueRemit = (fileName, csv) =>
  eppRequest({ url: C.ACTION, method: "POST", data: { action: "upload", fileName, csv } });
