/** The rows last changed first, never-changed ones last (by changedKey, YYYYMMDDHHMISS). */
export const lastChangedFirst = (rows) =>
  [...rows].sort((a, b) => (b.changedKey || "").localeCompare(a.changedKey || ""));
