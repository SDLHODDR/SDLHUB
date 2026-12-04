import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/*
 * System > Masters code tables kept one record at a time (kind "state" | "station").
 * Codes are sent exactly as listed (one station's code is blank).
 */

// { config: { kind, title, keyLabel, keyMax, fields }, options: { name: [{ value, label }] }, list: [{ code, label }] }
export const getCodeTable = (kind) => eppRequest({ url: EPP_API.CODE_TABLE.GET, method: "GET", params: { kind } });

// { code, values: { FIELD: value }, changedOn, changedBy, status }
export const getCodeTableRow = (kind, code) =>
  eppRequest({ url: EPP_API.CODE_TABLE.ROW, method: "GET", params: { kind, code } });

// Returns { record, list }.
export const saveCodeTableRow = ({ kind, isNew, code, values }) =>
  eppRequest({ url: EPP_API.CODE_TABLE.SAVE, method: "POST", data: { kind, isNew, code, values } });
