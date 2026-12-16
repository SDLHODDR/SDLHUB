/* Production > Work Order: shared constants and checks. */

export const WO_STATUS_BADGE = { T: "bg-warning", P: "bg-warning", R: "bg-success", C: "bg-info", X: "bg-danger" };

export const isPending = (order) => order?.status === "T" || order?.status === "P";

export const EMPTY_WO = { bomCode: "", operation: "", date: "", quantity: "" };

const QTY_RE = /^\d{1,10}(\.\d{1,3})?$/;

/** The form's errors: { field: message }. */
export const woErrors = (form, { minDate, maxDate }) => {
  const errors = {};
  const qty = String(form.quantity).trim();
  if (!form.bomCode) errors.bomCode = "Please select the BOM.";
  if (!form.operation) errors.operation = "Please select the operation.";
  if (!form.date) errors.date = "Please enter the date.";
  else if (outOfYear(form.date, minDate, maxDate)) errors.date = "The date must be in the chosen year.";
  if (!QTY_RE.test(qty) || Number(qty) <= 0) errors.quantity = "Please enter a quantity above 0 (up to 3 decimals).";
  return errors;
};

export const outOfYear = (date, minDate, maxDate) =>
  Boolean((minDate && date < minDate) || (maxDate && date > maxDate));

/**
 * The item used per material when an order is opened to authorize: { lineId: itemCode }. The material itself, or its only
 * alternate when the material is short and the alternate isn't.
 */
export const firstChoices = (lines) =>
  Object.fromEntries(
    lines.map((l) => [l.id, l.short && l.alts.length === 1 && !l.alts[0].short ? l.alts[0].itemCode : l.itemCode]),
  );

/** The table's rows: each material, then its alternates. `choices`: the items picked (authorizing), kept in the rows. */
export const materialRows = (lines, choices = null) =>
  lines.flatMap((l) => {
    const row = (item, isAlt) => ({
      ...item,
      key: `${l.id}|${isAlt ? item.itemCode : ""}`,
      lineId: l.id,
      operation: l.operation,
      isAlt,
      lineShort: l.short,
      picked: choices ? choices[l.id] === item.itemCode : false,
    });
    return [row(l, false), ...l.alts.map((a) => row(a, true))];
  });
