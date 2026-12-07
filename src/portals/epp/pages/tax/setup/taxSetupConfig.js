/*
 * Tax set-up forms: [name, label, type, optionsKey, required, col] by section, in the old
 * pages' order. Types (as the server's EPP_TAX_FIELDS):
 *   key    the record's code (typed for a new one, fixed afterwards)
 *   text   saved in capitals          num   decimal          int   digits only
 *   select one of options[optionsKey]  ("cctr" = cost centres of the form's account)
 *   group  tax group: picked from the list or typed (new group)
 *   multi  several of options[optionsKey]
 *   date   YYYY-MM-DD
 */
const C3 = "col-xl-3 col-md-4 col-sm-6";
const C2 = "col-xl-2 col-md-4 col-sm-6";

export const TAX_SECTIONS = {
  code: [
    ["TAX_CODE", "Tax Code", "key", null, true, C3],
    ["DESCR", "Description", "text", null, true, C3],
    ["EFFECT", "Effect", "select", "effects", true, C3],
    ["TAUTH_CODE", "Tax Authority", "select", "authorities", false, C3],
    ["ACCT_CODE", "A/c", "select", "accounts", false, C3],
    ["CCTR_CODE", "Cost Center", "select", "cctr", false, C3],
    ["TAX_GROUP", "Tax Group", "group", "taxGroups", true, C3],
    ["TAX_TYPE", "Tax Type", "select", "taxTypes", false, C3],
    ["ROUND", "Round", "select", "rounds", false, C3],
    ["ROUND_TO", "Round To", "num", null, false, C3],
    ["PAY_TAX", "Hold & Pay", "select", "yesNo", false, C3],
    ["PRINT_TAX", "Print Tax on Document", "select", "yesNo", false, C3],
    ["EDIT_OPTION", "Edit Option", "select", "yesNo", false, C3],
    ["SERIES_EDIT", "Series Edit", "multi", "tranRefs", false, "col-xl-9 col-md-8"],
  ],
  base: [
    ["APPLY_ON", "Apply On", "select", "applyOn", true, C3],
    ["APPLY_PERC", "Apply Percentage", "num", null, true, C3],
    ["APPLY_OPERATOR", "Apply Operator", "select", "operators", false, C3],
  ],
  baseSeq: [
    ["TAX_CODE", "Tax Code", "select", "seqCodes", true, "col-xl-4 col-md-6"],
    ["SEQ_NO", "Sequence", "int", null, true, C2],
  ],
  set: [
    ["SLAB_BASE", "Slab Base", "select", "applyOn", true, C2],
    ["RECO_PERC", "Reco %", "num", null, false, C2],
    ["ACCT_CODE_RECO", "A/c Reco", "select", "accounts", false, C3],
    ["CCTR_CODE_RECO", "Cost Center Reco", "select", "cctr", false, C3],
    ["HOLD_TAX", "Hold Tax", "select", "yesNo", false, C2],
  ],
  rate: [
    ["EFF_FROM", "Effect From", "date", null, true, C3],
    ["EFF_TO", "Effect To", "date", null, false, C3],
    ["RATE", "Rate", "num", null, true, C3],
    ["RATE_SLAB", "Rate Slab", "text", null, true, C3],
    ["TAX_TYPE", "Tax Type", "select", "rateTypes", false, C3],
    ["MIN_SLAB", "Minimum Slab", "num", null, false, C3],
    ["MAX_SLAB", "Maximum Slab", "num", null, false, C3],
  ],
  env: [
    ["TAX_ENV", "Tax Environment Code", "key", null, true, C3],
    ["DESCR", "Description", "text", null, true, "col-xl-4 col-md-8"],
    // Sales orders use the environment only up to this date (empty = no end date).
    ["STATUS_DATE", "Valid Up To", "date", null, false, C2],
  ],
  envState: [
    ["STATE_CODE_FR", "State Code From", "select", "states", true, C3],
    ["STATE_CODE_TO", "State Code To", "select", "states", true, C3],
    ["TAX_CLASS", "Tax Class", "select", "taxClasses", true, C3],
    ["TAX_CHAP", "Tax Chapter", "select", "taxChapters", true, C3],
  ],
  envSeq: [
    ["REF_SER", "Reference Series", "select", "tranRefs", true, C3],
    ["SEQ_NO", "Sequence No", "int", null, true, C3],
    ["TAX_CODE", "Tax Code", "select", "seqCodes", true, "col-xl-4 col-md-6"],
  ],
};

/** The table each section is saved to (field sizes come from it). */
export const TAX_SECTION_TABLE = {
  code: "BCS_TAX_CODES",
  base: "BCS_TAX_BASE",
  baseSeq: "BCS_TAX_BASED_SEQ",
  set: "BCS_TAX_SET",
  rate: "BCS_TAX_SET_RATE",
  env: "BCS_TAX_ENVIRONMENTS",
  envState: "BCS_TAX_ENV_STATE",
  envSeq: "BCS_TAX_ENV_SEQ",
};

/** The account field each cost-centre field depends on. */
export const TAX_CCTR_OF = { CCTR_CODE: "ACCT_CODE", CCTR_CODE_RECO: "ACCT_CODE_RECO" };

export const emptyTaxValues = (section) =>
  Object.fromEntries(TAX_SECTIONS[section].map(([name, , type]) => [name, type === "multi" ? [] : ""]));

/** Required fields left empty: { name: message }. */
export const requiredErrors = (section, values) => {
  const errors = {};
  TAX_SECTIONS[section].forEach(([name, label, type, , required]) => {
    const value = values[name];
    const empty = Array.isArray(value) ? value.length === 0 : !String(value ?? "").trim();
    if (required && empty)
      errors[name] = `Please ${["select", "group", "multi", "date"].includes(type) ? "select" : "enter"} the ${label.toLowerCase()}.`;
  });
  return errors;
};

/** Text size of a column, for maxLength ({ TABLE: { COLUMN: length | [precision, scale] } }). */
export const maxLengthOf = (sizes, section, name) => {
  const size = sizes?.[TAX_SECTION_TABLE[section]]?.[name];
  if (Array.isArray(size)) return size[0] ? size[0] + (size[1] ? 1 : 0) : undefined;
  return size || undefined;
};

export const STATUS_BADGE = {
  A: ["Active", "bg-success"],
  T: ["Pending Authorization", "bg-warning"],
  N: ["Inactive", "bg-secondary"],
};
