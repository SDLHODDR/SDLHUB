/* Visitor Log helpers: times are 24-hour "HH:MM". */

const pad2 = (n) => String(n).padStart(2, "0");

/** The current time as "HH:MM". */
export const nowHHMM = () => {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

/** "15:30" -> "03:30 PM" (as the old page showed times); "" stays "". */
export const show12 = (hhmm) => {
  const m = /^(\d{2}):(\d{2})/.exec(hhmm || "");
  if (!m) return "";
  const h = Number(m[1]);
  return `${pad2(h % 12 || 12)}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
};
