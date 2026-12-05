import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/*
 * System > Masters: simple lookup tables.
 *   kind "master" - Masters (ID + description)
 *   kind "code"   - Master Code (ID + code + description)
 */

// Masters the user may edit: { kind, hasCode, tables: [{ tab, title }] }.
export const getEppMasterTables = (kind) =>
  eppRequest({
    url: EPP_API.MASTERS.TABLES,
    method: "GET",
    params: { kind },
    dedupe: true,
  });

// Rows of one master: { tab, title, codeMax, descMax, rows: [{ id, code?, description }] }.
export const getEppMasterRows = (kind, tab) =>
  eppRequest({
    url: EPP_API.MASTERS.ROWS,
    method: "GET",
    params: { kind, tab },
  });

// Adds a row (no id) or changes its description (a code is set only when adding).
export const saveEppMasterRow = ({ kind, tab, id, code, description }) =>
  eppRequest({
    url: EPP_API.MASTERS.SAVE,
    method: "POST",
    data: { kind, tab, id: id || "", code: code || "", description },
  });
