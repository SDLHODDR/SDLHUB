/* Helpers shared by the Outward tabs. */

export const ok = (res, fallback) => {
  if (!res?.status)
    throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

// Keep an old outward's value in a list even if it is no longer listed.
export const withValue = (options, value, label = value) =>
  value && !options.some((o) => o.value === value)
    ? [{ value, label }, ...options]
    : options;

// Delivery status label (old rows may have none: shown as in process).
export const statusLabel = (statuses, value) =>
  (statuses || []).find((s) => s.value === (value || "P"))?.label ||
  value ||
  "";
