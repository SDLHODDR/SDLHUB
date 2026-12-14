/* Stores > Allocation Order: shared constants and formats. */

export const ALO_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", C: "bg-success" };

const fixed = (v, d) =>
  v === "" || v === null || v === undefined || Number.isNaN(Number(v)) ? "" : Number(v).toFixed(d);

/** Order quantities have 2 decimals. */
export const qty2 = (v) => fixed(v, 2);

/** "" when a quantity is fine (above 0, up to 2 decimals), else the message. */
export const qty2Error = (v) => {
  const s = String(v ?? "").trim();
  if (!s) return "Please enter the quantity.";
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(s) || Number(s) <= 0) return "Please enter a quantity above 0 (up to 2 decimals).";
  return "";
};
