/* PO Amendment helpers. */

export const AMD_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", C: "bg-success" };

/* Two values differ (numbers compared as numbers). */
export const changed = (oldValue, newValue) => {
  if (oldValue === "" || oldValue === null || oldValue === undefined) return false;
  const a = Number(oldValue);
  const b = Number(newValue);
  if (Number.isFinite(a) && Number.isFinite(b) && String(oldValue).trim() !== "" && String(newValue).trim() !== "")
    return a !== b;
  return String(oldValue).trim() !== String(newValue ?? "").trim();
};
