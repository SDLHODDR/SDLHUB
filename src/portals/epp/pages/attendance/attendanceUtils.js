import { isoToDate } from "../../../../shared/utils/formatUtils";

/* Shared by the Admin > Attendance screens. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-05" -> "05-Dec-2026" ("" stays ""). */
export const showDate = (iso) => {
  const d = isoToDate(iso);
  return d ? `${String(d.getDate()).padStart(2, "0")}-${MONTHS[d.getMonth()]}-${d.getFullYear()}` : "";
};

/** "2026-12-05" -> "Sat, 05-Dec-2026". */
export const showDay = (iso) => {
  const d = isoToDate(iso);
  return d ? `${d.toLocaleDateString("en-GB", { weekday: "short" })}, ${showDate(iso)}` : "";
};

/** ISO date `days` from `iso`. */
export const addDays = (iso, days) => {
  const d = isoToDate(iso);
  if (!d) return "";
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Field errors of a failed request ({} when none). */
export const fieldErrors = (error) => {
  const errors = error?.data?.errors;
  return errors && typeof errors === "object" && !Array.isArray(errors) ? errors : {};
};

/* Attendance grids: status legend [code, label, colour], row colours and day column heads. */
export const LEGEND = [
  ["P", "Present", ""],
  ["A", "Absent", "#ffd1d5"],
  ["L", "Leave", "#c6dfff"],
  ["N", "Leave approved", "#80BA9D"],
  ["R", "Regularized", "#FFDB99"],
  ["T", "Tour", "#78E8BB"],
  ["O", "Outdoor duty", "#E2E297"],
  ["TO", "Outdoor tour", "#66B3B3"],
  ["W/H", "Week off / holiday", "#BFBFBF"],
];

/** Status pill: the old colour; present (no colour) in green. */
export const statusStyle = (color) => (color ? { backgroundColor: color } : { backgroundColor: "#d1f2dd", color: "#146c43" });

/** Left stripe colour of a row. */
export const rowStripe = (row) => ({ "--epp-day-c": row.color || "#7bd39a" });

/** Whole row in the status colour (as the old Daily / Employee Attendance pages); present rows stay white. */
export const rowTint = (row, bg = row.color) => ({ ...rowStripe(row), "--epp-day-bg": bg || "#fff" });

/** Field Leave (as the old page): only approved-leave rows are coloured. */
export const leaveTint = (row) => rowTint(row, row.status === "N" ? "#FFD4DB" : "");

/** Header cells matching <DayCells />. */
export const DAY_HEADS = ["In – Out", "Work Hr", "On Desk", "Off Desk", "Terrace", "Status", "Day"];
