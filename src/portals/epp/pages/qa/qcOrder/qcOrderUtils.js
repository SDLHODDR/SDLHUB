/* QA > QC Order: shared constants and checks. */

export const QCO_STATUS_BADGE = { U: "bg-info", N: "bg-danger", T: "bg-warning", C: "bg-success" };

const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;

/** A quantity in thousandths (null when not a valid one; blank = 0). */
export const milli = (v) => {
  const s = String(v ?? "").trim();
  if (s === "") return 0;
  return QTY_RE.test(s) ? Math.round(Number(s) * 1000) : null;
};

export const fromMilli = (m) => String(Number((m / 1000).toFixed(3)));

/** The failed quantity: quantity - sample - retention - passed ("" while one of them isn't valid). */
export const failedQty = (quantity, f) => {
  const parts = [f.sampleQty, f.retQty, f.passedQty].map(milli);
  if (parts.some((p) => p === null)) return "";
  return fromMilli((milli(quantity) ?? 0) - parts.reduce((a, b) => a + b, 0));
};

/** The test's errors: { field: message }. sending: every observation is needed. */
export const qcoErrors = (form, results, specs, data, sending) => {
  const errors = {};
  const { minDate, maxDate, today, order, lotEditable } = data;
  if (!form.relDate) errors.relDate = "Please enter the date.";
  else if ((minDate && form.relDate < minDate) || (maxDate && form.relDate > maxDate))
    errors.relDate = "The date must be in the chosen year.";
  else if (form.relDate < order.date) errors.relDate = "The date can't be before the order date.";
  else if (today && form.relDate > today) errors.relDate = "The date can't be after today.";
  if (lotEditable && !String(form.lotNo || "").trim()) errors.lotNo = "Please enter the AR / lot number.";
  const labels = { sampleQty: "QC sample quantity", retQty: "retention quantity", passedQty: "passed quantity" };
  for (const [k, label] of Object.entries(labels)) {
    if (milli(form[k]) === null) errors[k] = `Please enter a valid ${label} (up to 3 decimals).`;
  }
  if (!errors.passedQty && String(form.passedQty ?? "").trim() === "")
    errors.passedQty = "Please enter the passed quantity.";
  if (!errors.sampleQty && !errors.retQty && !errors.passedQty && Number(failedQty(order.quantity, form)) < 0)
    errors.passedQty = `Sample, retention and passed quantity add up to more than the quantity (${order.quantity}).`;
  if (sending) {
    const empty = specs.filter((s) => !String(results[s.specCode] ?? "").trim()).map((s) => s.specCode);
    if (!specs.length)
      errors.results = "This item has no specifications for this company. Please add them in QC Item Specs.";
    else if (empty.length) errors.results = `Please enter the observation of ${empty.join(", ")}.`;
  }
  return errors;
};
