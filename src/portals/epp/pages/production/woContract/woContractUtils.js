/* Production > Work Order (Contract): shared constants and checks. */

export const WC_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };

export const EMPTY_WC = { date: "", suppCode: "", refOrder: "", bomCode: "", quantity: "", remarks: "" };
export const EMPTY_PACK = { bomCode: "", quantity: "", used: "" };

const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;
export const qtyOk = (v) => QTY_RE.test(String(v ?? "").trim()) && Number(v) > 0;

/** The Work Order tab's errors: { field: message }. `materials`: false = Get Data only (no materials asked). */
export const wcErrors = (form, { minDate, maxDate }) => {
  const errors = {};
  if (!form.date) errors.date = "Please enter the date.";
  else if ((minDate && form.date < minDate) || (maxDate && form.date > maxDate))
    errors.date = "The date must be in the chosen year.";
  if (!form.suppCode) errors.suppCode = "Please select the supplier.";
  if (!String(form.refOrder || "").trim()) errors.refOrder = "Please enter the reference order.";
  if (!form.bomCode) errors.bomCode = "Please select the BOM.";
  if (!qtyOk(form.quantity)) errors.quantity = "Please enter a process quantity above 0 (up to 3 decimals).";
  if (!String(form.remarks || "").trim()) errors.remarks = "Please enter the remarks.";
  return errors;
};

/** The item chosen per material: { lineId: itemCode | "" } (from the server's `chosen`). */
export const choicesOf = (lines) => Object.fromEntries((lines || []).map((l) => [l.id, l.chosen || ""]));
