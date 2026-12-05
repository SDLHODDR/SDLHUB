import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/*
 * System > Masters > Audit Log: which columns of a table have their changes logged, and the
 * changes logged. Saving or deleting a column also rebuilds the table's audit trigger on the server.
 */

// { audited: [{ table, description, group, count }], candidates: [table] }
export const getAuditTables = () =>
  eppRequest({ url: EPP_API.AUDIT_LOG.TABLES, method: "GET" });

// { table, group, description, configured, columns, pkColumns, keyColumns, available,
//   audited: [{ column, description, lastChange }], trigger }
export const getAuditTable = (table) =>
  eppRequest({ url: EPP_API.AUDIT_LOG.TABLE, method: "GET", params: { table } });

// Adds an audited column; group, description and key columns apply to the whole table.
export const saveAuditColumn = ({ table, group, description, column, columnDesc, keyColumns }) =>
  eppRequest({
    url: EPP_API.AUDIT_LOG.SAVE,
    method: "POST",
    data: { table, group, description, column, columnDesc, keyColumns },
  });

export const deleteAuditColumn = (table, column) =>
  eppRequest({ url: EPP_API.AUDIT_LOG.DELETE, method: "POST", data: { table, column } });

// The table's logged changes, latest first (at most 1000): { rows: [{ operation, column, columnDesc,
// rowKey, oldValue, newValue, by, byName, on }], limited }. column / operation / from / to are optional.
export const getAuditChanges = ({ table, column, operation, from, to }) =>
  eppRequest({ url: EPP_API.AUDIT_LOG.CHANGES, method: "GET", params: { table, column, operation, from, to } });
