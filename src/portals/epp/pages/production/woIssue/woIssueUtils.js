import { qtyError } from "../../stores/indent/indentUtils";

/* Production > Work Order Issue: shared constants and checks. */

export const WI_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };

const round3 = (n) => Math.round(n * 1000) / 1000;

/** The issue's own quantities: { lot key: quantity }. */
export const pickedOf = (items) =>
  Object.fromEntries((items || []).flatMap((m) => m.lots.filter((l) => l.quantity).map((l) => [l.key, l.quantity])));

/** A material's quantity being issued. */
export const totalOf = (item, picked) => round3(item.lots.reduce((sum, l) => sum + (Number(picked[l.key]) || 0), 0));

/** What ticking a lot fills in: what the material still needs, at most the lot's stock. */
export const fillQty = (item, lot, picked) => {
  const left = round3(Number(item.maxQty) - totalOf(item, picked));
  const qty = Math.min(left, Number(lot.stock) || 0);
  return qty > 0 ? qty.toFixed(3) : "";
};

/** The lots' errors: { lots | item_<code> | lot_<key>: message }. */
export const lotErrors = (items, picked) => {
  const errors = {};
  items.forEach((m) => {
    m.lots.forEach((l) => {
      if (!(l.key in picked)) return;
      const error = qtyError(picked[l.key]);
      if (error) errors[`lot_${l.key}`] = error;
      else if (Number(picked[l.key]) > Number(l.stock))
        errors[`lot_${l.key}`] = `Quantity greater than lot quantity (${l.stock}).`;
    });
    if (totalOf(m, picked) > Number(m.maxQty))
      errors[`item_${m.itemCode}`] = `Issue quantity greater than item quantity: at most ${m.maxQty} ${m.unit}.`;
  });
  if (!Object.keys(errors).length && !items.some((m) => m.lots.some((l) => l.key in picked)))
    errors.lots = "Please tick the lots to issue.";
  return errors;
};

/** The date's error: "" when fine. */
export const dateError = (date, what, { minDate, maxDate }) => {
  if (!date) return `Please enter the ${what}.`;
  if (minDate && date < minDate) return `The ${what} must be in the chosen year.`;
  return maxDate && date > maxDate ? `The ${what} can't be in the future or after the chosen year.` : "";
};

/** A return's lots' errors: { lots | lot_<key>: message }. */
export const returnErrors = (items, picked) => {
  const errors = {};
  items.forEach((m) =>
    m.lots.forEach((l) => {
      if (!(l.key in picked)) return;
      const error = qtyError(picked[l.key]);
      if (error) errors[`lot_${l.key}`] = error;
      else if (Number(picked[l.key]) > Number(l.max)) errors[`lot_${l.key}`] = `Maximum return quantity: ${l.max}.`;
    }),
  );
  if (!Object.keys(picked).length) errors.lots = "Please tick the lots returned.";
  return errors;
};
