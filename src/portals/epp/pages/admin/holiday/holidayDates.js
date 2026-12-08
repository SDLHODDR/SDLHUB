export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const pad = (n) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" of year, month (0-11), day. */
export const isoOf = (year, month, day) => `${year}-${pad(month + 1)}-${pad(day)}`;

/** "2026-12-05" -> "05-Dec-2026". */
export const showIso = (iso) =>
  iso ? `${iso.slice(8, 10)}-${MONTHS[Number(iso.slice(5, 7)) - 1]}-${iso.slice(0, 4)}` : "";

export const daysIn = (year, month) => new Date(year, month + 1, 0).getDate();

/** Weekday of the 1st, Monday = 0 ... Sunday = 6. */
export const firstWeekday = (year, month) => (new Date(year, month, 1).getDay() + 6) % 7;
