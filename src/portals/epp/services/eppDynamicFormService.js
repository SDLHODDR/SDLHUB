import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Data Process > Dynamic Form: find a table's rows by one column, change one or add one. */

// { tables: [{value, label}], criteria: [{value, label, needsValue}], maxRows }
export const getDynamicFormPage = () => eppRequest({ url: EPP_API.DYNAMIC_FORM.GET });

// { table, editable, reason, keys, columns: [{name, type, size, ..., key, secret, editable, insertable, required, searchable}] }
export const getDynamicFormTable = (table) => eppRequest({ url: EPP_API.DYNAMIC_FORM.GET, params: { table } });

// { sql, rows, more }; field errors (column, criteria, value) in error.data.errors.
export const searchDynamicForm = ({ table, column, criteria, value }) =>
  eppRequest({ url: EPP_API.DYNAMIC_FORM.GET, method: "POST", data: { table, column, criteria, value } });

// Change a row: changes { COL: { old, new } }. Returns { row } as saved.
export const saveDynamicFormRow = (table, key, changes) =>
  eppRequest({ url: EPP_API.DYNAMIC_FORM.SAVE, method: "POST", data: { table, key, changes } });

// Add a row: values { COL: value }. Returns { row } as saved.
export const addDynamicFormRow = (table, values) =>
  eppRequest({ url: EPP_API.DYNAMIC_FORM.SAVE, method: "POST", data: { table, values } });

// Change History of a table: { rows: [{ id, column, rowKey, oldValue, newValue, by, byName, on }], limited }
export const getDynamicFormLog = (table) => eppRequest({ url: EPP_API.DYNAMIC_FORM.LOG, method: "POST", data: { table } });
