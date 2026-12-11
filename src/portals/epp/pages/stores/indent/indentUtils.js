/* Stores > Indent: shared constants and checks. */

export const IND_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", O: "bg-success", C: "bg-danger" };

const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;

/** Quantity check: "" when fine, else the message. */
export const qtyError = (value) => {
  const v = String(value ?? "").trim();
  if (!v) return "Please enter the quantity.";
  if (!QTY_RE.test(v) || Number(v) <= 0) return "Please enter a quantity above 0 (up to 3 decimals).";
  return "";
};

export const EMPTY_LINE = {
  id: "",
  itemCode: "",
  priority: "",
  quantity: "",
  suppCode: "",
  packCode: "",
  reqDate: "",
  instruction: "",
  remarks: "",
};
