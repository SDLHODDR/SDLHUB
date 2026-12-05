/* Number formats for EPP screens (Indian digit grouping). */

const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 12345.5 -> "12,345.50" (accounting amounts, as the old num2 but grouped). */
export const formatMoney = (value) => money.format(Number(value) || 0);
