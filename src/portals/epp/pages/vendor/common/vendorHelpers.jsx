/* Small helpers for the Vendor Master list tabs (Customer, Supplier, ...). */

export const dash = <span className="text-muted">-</span>;
export const show = (v) => (v ? v : dash);
export const labelOf = (options, value) => options?.find((o) => o.value === value)?.label || value;

/** { field: message } for the listed [field, message] pairs left blank. */
export const required = (values, list) =>
  Object.fromEntries(list.filter(([name]) => !String(values[name] || "").trim()).map(([name, msg]) => [name, msg]));
