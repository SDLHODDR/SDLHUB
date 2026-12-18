/* Production > Adhoc Issue Request: shared constants and checks. */

export const AR_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", Y: "bg-success" };

export const EMPTY_AR = { workOrder: "", remarks: "" };
export const EMPTY_ITEM = { operation: "", itemCode: "", quantity: "" };

const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;

/** The Add Item errors: { field: message }. unit: the chosen item's. */
export const itemErrors = (item, unit) => {
  const errors = {};
  const q = String(item.quantity ?? "").trim();
  if (!item.operation) errors.operation = "Please select the operation.";
  if (!item.itemCode) errors.itemCode = "Please select the item.";
  if (!QTY_RE.test(q) || Number(q) <= 0) errors.quantity = "Please enter a quantity above 0 (up to 3 decimals).";
  else if (String(unit || "").toUpperCase() === "NOS" && !Number.isInteger(Number(q)))
    errors.quantity = "The quantity of a NOS item must be a whole number.";
  return errors;
};
