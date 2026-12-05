// Number and label formats of the EPP dashboard.

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const formatAmount = (value) => `₹ ${inr.format(Number(value) || 0)}`;
export const formatCount = (value) => inr.format(Number(value) || 0);

/** Ageing bucket label: "30" -> "≤ 30 days", "Above 120" -> "> 120 days". */
export const dayBucketLabel = (label) =>
  label.startsWith("Above") ? `> ${label.replace("Above ", "")} days` : `≤ ${label} days`;
