/* Shared by the Item Type, Item Series, Items and Site Items screens. */

export const ITEM_STATUS_OPTIONS = [
  { value: "A", label: "Active" },
  { value: "N", label: "Inactive" },
];

export const ITEM_STATUS_BADGE = {
  A: ["Active", "bg-success"],
  N: ["Inactive", "bg-secondary"],
  T: ["Pending Authorization", "bg-warning"],
};

/** Typed text kept to what a number field takes: digits (and one "." unless int). */
export const cleanNumber = (raw, int = false) => {
  const text = String(raw ?? "").replace(int ? /\D/g : /[^\d.]/g, "");
  if (int) return text;
  const [whole, ...rest] = text.split(".");
  return rest.length ? `${whole}.${rest.join("")}` : whole;
};

/** Text size of a column for maxLength (sizes: { COLUMN: length | [precision, scale] }). */
export const maxLengthOf = (sizes, name) => {
  const size = sizes?.[name];
  if (Array.isArray(size)) return size[0] ? size[0] + (size[1] ? 1 : 0) : undefined;
  return size || undefined;
};

/** "Please select / enter the <label>." */
export const requiredMessage = (label, type) =>
  `Please ${["select", "loc", "bom", "multi"].includes(type) ? "select" : "enter"} the ${label.toLowerCase()}.`;

/** Sites (ordered by company) marked where each company starts: [{ ...site, firstOfGroup }]. */
export const withGroups = (sites) =>
  sites.map((s, i) => ({ ...s, firstOfGroup: i === 0 || sites[i - 1].finEntity !== s.finEntity }));
