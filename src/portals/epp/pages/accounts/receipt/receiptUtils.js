/* Accounts > Receipt pages: amounts. */

// A typed bill / line amount: up to 12 digits and 2 decimals.
export const AMOUNT_RE = /^\d{0,12}(\.\d{0,2})?$/;
export const num = (v) => Number(v) || 0;
// 1234.5 -> "1,234.50" (Indian grouping); "" stays "".
export const money = (v) =>
  v === "" || v == null
    ? ""
    : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// The ticked rows' amounts added up (ticks = { key: amount }).
export const tickedTotal = (rows, ticks) => rows.reduce((s, r) => s + (r.key in ticks ? num(ticks[r.key]) : 0), 0);
