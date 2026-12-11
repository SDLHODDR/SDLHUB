/* Helpers shared by the Maintenance masters (dates, byte limits, API field errors). */

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "YYYY-MM-DD" -> "09-Dec-2026" */
export const showDate = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || "");
  return m ? `${m[3]}-${SHORT_MONTHS[Number(m[2]) - 1]}-${m[1]}` : "-";
};

/** "YYYY-MM-DD" -> Date (local) for SDLCalendar, or null */
export const toDate = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

/** Date -> "YYYY-MM-DD" (local), or "" */
export const toYmd = (date) =>
  date instanceof Date && !Number.isNaN(date.getTime())
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
    : "";

export const byteLength = (text) => new TextEncoder().encode(text || "").length;

/** Cuts text so it fits a VARCHAR2(n BYTE) column. */
export const cutToBytes = (text, max) => {
  let v = text || "";
  while (byteLength(v) > max) v = Array.from(v).slice(0, -1).join("");
  return v;
};

/** Field errors from a 422 response ({ errors: { field: message } }), or {}. */
export const fieldErrors = (error) => error?.data?.errors || error?.response?.data?.errors || {};
