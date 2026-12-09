/* Purchase Order helpers. */

export const QTY_RE = /^\d{1,12}(\.\d{1,3})?$/;
export const RATE_RE = /^\d{1,12}(\.\d{1,4})?$/;

/* "1234.5" -> "1,234.50" ('' stays ''). */
export const money = (value) => {
  if (value === "" || value === null || value === undefined) return "";
  const n = Number(value);
  return Number.isFinite(n)
    ? n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : String(value);
};

/* Quantity: up to 3 decimals, as typed. */
export const qtyText = (value) => {
  if (value === "" || value === null || value === undefined) return "";
  const n = Number(value);
  return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : String(value);
};

/* '' when fine, else the message. */
export const qtyError = (value) => {
  const v = String(value ?? "").trim();
  if (!v) return "Please enter the quantity.";
  if (!QTY_RE.test(v) || Number(v) <= 0) return "Please enter a quantity above 0 (up to 3 decimals).";
  return "";
};

export const rateError = (value) => {
  const v = String(value ?? "").trim();
  if (!v) return "Please enter the rate.";
  if (!RATE_RE.test(v)) return "Please enter a valid rate (up to 4 decimals).";
  return "";
};

export const PO_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", O: "bg-success", C: "bg-dark" };
