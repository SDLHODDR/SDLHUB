import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/*
 * System code tables kept one record at a time (kind "state" | "station" | ... | "finent" | "site").
 * Codes are sent exactly as listed (one station's code is blank).
 */

// { config: { kind, title, keyLabel, keyMax, fields }, options: { name: [{ value, label }] }, list: [{ code, label }] }
export const getCodeTable = (kind) => eppRequest({ url: EPP_API.CODE_TABLE.GET, method: "GET", params: { kind } });

// { code, values: { FIELD: value }, changedOn, changedBy, status }
export const getCodeTableRow = (kind, code) =>
  eppRequest({ url: EPP_API.CODE_TABLE.ROW, method: "GET", params: { kind, code } });

// Every record with its values (the table view): [{ code, values: { FIELD: value }, changedOn, changedBy }]
export const getCodeTableRows = (kind) =>
  eppRequest({ url: EPP_API.CODE_TABLE.ROWS, method: "GET", params: { kind } });

// Returns { record, list }.
export const saveCodeTableRow = ({ kind, isNew, code, values }) =>
  eppRequest({ url: EPP_API.CODE_TABLE.SAVE, method: "POST", data: { kind, isNew, code, values } });

// Sites: the site's registrations [{ refCode, refName, regNo, regDate, usage, display }].
export const getSiteRegistrations = (code) =>
  eppRequest({ url: EPP_API.CODE_TABLE.SITE_REGS, method: "GET", params: { code } });
