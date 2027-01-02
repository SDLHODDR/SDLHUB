/* Month keys (YYYY-MM) for the month bar of the table views. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NO = Object.fromEntries(MONTHS.map((m, i) => [m.toUpperCase(), i + 1]));

export const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export const shiftMonth = (key, by) => {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + by, 1));
};

export const monthLabel = (key) => {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

const key = (y, m) => (m >= 1 && m <= 12 ? `${y.length === 2 ? `20${y}` : y}-${String(m).padStart(2, "0")}` : null);

/** The YYYY-MM of a date text: 2026-12-31, 31-Dec-2026, 31-DEC-26, 31-12-2026, 31/12/2026 or December-2026; else null. */
export const monthOfDate = (value) => {
  const s = String(value || "").trim();
  let m = /^(\d{4})-(\d{2})/.exec(s);
  if (m) return key(m[1], Number(m[2]));
  m = /^\d{1,2}[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ](\d{4}|\d{2})\b/.exec(s);
  if (m) return key(m[2], MONTH_NO[m[1].toUpperCase()]);
  m = /^\d{1,2}[-/.](\d{1,2})[-/.](\d{4})\b/.exec(s);
  if (m) return key(m[2], Number(m[1]));
  m = /^([A-Za-z]{3})[A-Za-z]*[-/ ](\d{4})\b/.exec(s);
  if (m) return key(m[2], MONTH_NO[m[1].toUpperCase()]);
  return null;
};

/*
 * The month a table view opens on (months: the rows' YYYY-MM): this month, or the latest month with records when this month is outside the
 * financial year (April - March) of the records (an earlier EPP year is open).
 */
export const defaultMonth = (months) => {
  const now = monthKey(new Date());
  const known = months.filter(Boolean).sort();
  if (!known.length) return now;
  const [y, m] = known[0].split("-").map(Number);
  const from = `${m < 4 ? y - 1 : y}-04`;
  return now >= from && now <= shiftMonth(from, 11) ? now : known[known.length - 1];
};
