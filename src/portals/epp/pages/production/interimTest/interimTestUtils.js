/* Production > Interim Test: shared constants and checks. */

export const IT_STATUS_BADGE = { N: "bg-secondary", I: "bg-info", T: "bg-warning", A: "bg-success" };

export const EMPTY_IT = {
  workOrder: "",
  requestFor: "",
  date: "",
  stage: "",
  dest: "",
  containerQty: "",
  sampleQty: "",
  unit: "",
  sampleDate: "",
};

const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;
const qtyOk = (v) => QTY_RE.test(String(v ?? "").trim()) && Number(v) > 0;

/** The request's errors: { field: message }. */
export const itErrors = (form, { minDate, maxDate }) => {
  const errors = {};
  const outOfYear = (d) => (minDate && d < minDate) || (maxDate && d > maxDate);
  if (!form.workOrder) errors.workOrder = "Please select the work order.";
  if (!String(form.requestFor || "").trim()) errors.requestFor = "Please enter what the test is requested for.";
  if (!form.date) errors.date = "Please enter the date.";
  else if (outOfYear(form.date)) errors.date = "The date must be in the chosen year.";
  if (!form.stage) errors.stage = "Please select the stage.";
  if (!form.dest) errors.dest = "Please select Domestic or Export.";
  if (!qtyOk(form.containerQty)) errors.containerQty = "Please enter a container quantity above 0 (up to 3 decimals).";
  if (!qtyOk(form.sampleQty)) errors.sampleQty = "Please enter a sample quantity above 0 (up to 3 decimals).";
  if (!form.unit) errors.unit = "Please select the sample unit.";
  if (!form.sampleDate) errors.sampleDate = "Please enter the sample date.";
  else if (outOfYear(form.sampleDate)) errors.sampleDate = "The sample date must be in the chosen year.";
  return errors;
};

/** QC's errors before sending: { arNo, results }. */
export const resultErrors = (arNo, specs, results) => {
  const errors = {};
  if (!String(arNo || "").trim()) errors.arNo = "Please enter the AR number.";
  const empty = specs.filter((s) => !String(results[s.id] ?? "").trim());
  if (!specs.length) errors.results = "Please add the specifications to test.";
  else if (empty.length)
    errors.results = `Please enter the actual result of ${empty.map((s) => s.specCode).join(", ")}.`;
  return errors;
};
