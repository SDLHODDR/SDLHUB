import { showDate } from "../../attendance/attendanceUtils";

/* Shared by the NPD page, its tabs and the NPD task. */

const STATUS = {
  N: { text: "New", className: "bg-secondary" },
  T: { text: "In Progress", className: "bg-info" },
  C: { text: "Closed", className: "bg-success" },
};
/** Badge props of a product, stage or activity status. */
export const npdStatus = (status) => STATUS[status] || STATUS.N;

export const showRange = (r) => `${showDate(r.start) || "-"} to ${showDate(r.end) || "-"}`;

/** "01014, 01167" as names. */
export const namesOf = (codes, people) => codes.map((c) => people?.[c] || c).join(", ");

/** The active employees, plus the people already chosen who have left (so they aren't dropped on save). */
export const withPeople = (employees, codes, people) => [
  ...codes
    .filter((c) => c && !employees.some((e) => e.value === c))
    .map((c) => ({ value: c, label: `${c} - ${people?.[c] || "not active"}` })),
  ...employees,
];

/** Errors of the fields every form has; `what` is product | stage | activity. `within`: the dates it must lie in. */
export const commonErrors = (form, what, within = null) => {
  const e = {};
  if (!form.label.trim()) e.label = `Please enter the ${what} label.`;
  if (!form.descr.trim()) e.descr = `Please enter the ${what} description.`;
  if (!form.start) e.start = "Please select the expected start date.";
  if (!form.end) e.end = "Please select the expected end date.";
  else if (form.start && form.end < form.start) e.end = "The end date can't be before the start date.";
  if (within)
    ["start", "end"].forEach((k) => {
      if (form[k] && !e[k] && (form[k] < within.start || form[k] > within.end))
        e[k] = `Must be within ${showRange(within)}.`;
    });
  return e;
};

/** Error of a sequence ("" when fine); `others` are the rows it must differ from. */
export const seqError = (seq, others) => {
  const value = String(seq).trim();
  if (!/^\d{1,3}$/.test(value) || Number(value) < 1) return "Please enter a sequence from 1 to 999.";
  return others.some((o) => Number(o.seq) === Number(value)) ? `Sequence ${Number(value)} is already used.` : "";
};
