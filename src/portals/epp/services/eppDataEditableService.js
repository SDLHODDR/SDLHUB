import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Data Process > Editable: browse a SELECT's rows and correct one row at a time. */

// { table, editable, reason, keys, columns, total, filtered, rows }; query errors in error.data.errors.query
export const getDataEditableRows = ({ query, first, rows, search, sortField, sortDesc }) =>
  eppRequest({
    url: EPP_API.DATA_EDITABLE.ROWS,
    method: "POST",
    data: { query, first, rows, search, sortField, sortDesc },
  });

// changes: { COL: { old, new } }. Returns { row } as saved; field errors in error.data.errors.
export const saveDataEditableRow = (query, key, changes) =>
  eppRequest({ url: EPP_API.DATA_EDITABLE.SAVE, method: "POST", data: { query, key, changes } });

// Change log (BCS_INLINE_LOG) of a table, latest first:
// { rows: [{ id, column, rowKey, oldValue, newValue, by, byName, on }], limited }
export const getDataEditableLog = (table) => eppRequest({ url: EPP_API.DATA_EDITABLE.LOG, method: "POST", data: { table } });

// Change log of all tables, by date: { from, to, by: "" | "me" | code, logTable: "" | TABLE }
// -> { me, from, to, summary: [{ date, changes, records, tables, users, tableList, userList }],
//      rows: [{ id, table, column, rowKey, oldValue, newValue, by, byName, on }], limited, users, tables }
// Field errors (from, to, by, logTable) in error.data.errors.
export const getDataEditableChangeLog = ({ from, to, by, logTable }) =>
  eppRequest({ url: EPP_API.DATA_EDITABLE.LOG, method: "POST", data: { from, to, by, logTable } });
