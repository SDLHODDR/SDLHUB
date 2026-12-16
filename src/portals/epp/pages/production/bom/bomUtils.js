/** Error of a typed number above 0 (decimals allowed), "" when fine or empty and not required. */
export const numberError = (value, label, required = false) => {
  const v = String(value ?? "").trim();
  const name = label.toLowerCase();
  if (!v) return required ? `Please enter the ${name}.` : "";
  if (!/^\d+(\.\d+)?$/.test(v)) return `${label} must be a number.`;
  return Number(v) > 0 ? "" : `${label} must be above 0.`;
};

/** Minutes of a time typed as hh:mm, null when it isn't one. */
export const minutesOf = (value) => {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** 510 -> "08:30" */
export const timeText = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
