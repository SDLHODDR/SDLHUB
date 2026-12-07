import EppCodeMaster from "./EppCodeMaster";

const C3 = "col-xl-3 col-md-4 col-sm-6";
const C2 = "col-xl-2 col-md-4 col-sm-6";

// [name, label, type (key | text | int | num | select), optionsKey, required, col], as the server's EPP_CODE_MASTERS.
const FIELDS = [
  ["UNIT", "Unit", "key", null, true, C2],
  ["DESCR", "Description", "text", null, true, "col-xl-4 col-md-8"],
  ["SH_DESCR", "Short Description", "text", null, false, C3],
  ["DEC_OPT", "Decimals", "int", null, false, C2],
  ["ROUND", "Round", "select", "rounds", false, C3],
  ["ROUND_TO", "Round To", "num", null, false, C3],
  ["STATUS", "Status", "select", "statuses", true, C2],
];

/* EPP > Unit of Measure (menu uom.php): BCS_UOM. */
const EppUom = ({ entry }) => (
  <EppCodeMaster entry={entry} screen="uom" title="Unit of Measure" what="Unit" fields={FIELDS} />
);

export default EppUom;
