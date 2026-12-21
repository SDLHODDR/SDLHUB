/* SO Despatch helpers. */

export const SD_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", C: "bg-success", X: "bg-danger" };

export const sdBadge = (status, statusText) =>
  statusText === "Proforma" ? "bg-info" : SD_STATUS_BADGE[status] || "bg-secondary";

export const INV_FLAGS = [
  { value: "INVOICE", label: "Invoice" },
  { value: "PROFORMA", label: "Proforma" },
];

/* Number text -> number (blank / bad = 0). */
export const num = (v) => {
  const n = Number(String(v ?? "").trim());
  return Number.isFinite(n) ? n : 0;
};

export const qty3 = (v) => {
  const s = num(v).toFixed(3);
  return s.replace(/\.?0+$/, "") || "0";
};

/* '' when a quantity with at most 3 decimals (0 allowed), else the message. */
export const sdQtyError = (value) => {
  const v = String(value ?? "").trim();
  if (v === "") return "";
  if (!/^\d{1,10}(\.\d{1,3})?$/.test(v)) return "Up to 3 decimals.";
  return "";
};

/* A line's entered total over its ticked lots. */
export const lineQty = (line) => (line.lots || []).reduce((s, l) => s + (l.checked ? num(l.qty) : 0), 0);
