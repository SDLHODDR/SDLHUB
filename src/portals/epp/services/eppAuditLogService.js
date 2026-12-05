import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/*
 * System > Masters > Audit Log: which columns of a table have their changes logged.
 * Saving or deleting a column also rebuilds the table's audit trigger on the server.
 */

// { audited: [{ table, description, group, count }], candidates: [table] }
export const getAuditTables = () =>
  eppRequest({ url: EPP_API.AUDIT_LOG.TABLES, method: "GET" });

// { table, group, description, configured, columns, pkColumns, keyColumns, available, audited, trigger }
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
