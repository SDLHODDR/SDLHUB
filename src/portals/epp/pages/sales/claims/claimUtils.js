/* Claims: status colours and texts. */

export const CLAIM_BADGE = {
  N: "bg-secondary",
  T: "bg-info",
  P: "bg-warning",
  Y: "bg-primary",
  C: "bg-success",
  X: "bg-danger",
};
export const claimBadge = (status) => CLAIM_BADGE[status] || "bg-secondary";

// A line's expiry from the claim month: ok (above 0 months), near (above -7), expired.
export const EXPIRY_TEXT = { ok: "Not expired", near: "Expired within 6 months", expired: "Expired" };

export const money = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
};

// "2026-06" -> "Jun-2026"
export const monthText = (ym) => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym || "");
  if (!m) return "";
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1]}-${m[1]}`;
};
