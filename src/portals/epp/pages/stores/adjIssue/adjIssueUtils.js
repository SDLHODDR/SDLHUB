/* Stores > Adjustment Issue: shared constants and formats. */

export const ADI_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", Y: "bg-success" };

const fixed = (v, d) =>
  v === "" || v === null || v === undefined || Number.isNaN(Number(v)) ? "" : Number(v).toFixed(d);

/** Quantity / balance with 3 decimals. */
export const qty3 = (v) => fixed(v, 3);

/** Rate / amount with 2 decimals. */
export const amt2 = (v) => fixed(v, 2);
