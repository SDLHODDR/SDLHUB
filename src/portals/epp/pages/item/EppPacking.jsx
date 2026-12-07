import EppCodeMaster from "./EppCodeMaster";

const C3 = "col-xl-3 col-md-4 col-sm-6";
const C2 = "col-xl-2 col-md-4 col-sm-6";

// [name, label, type (key | text | int | num | select), optionsKey, required, col], as the server's EPP_CODE_MASTERS.
const FIELDS = [
  ["PACK_CODE", "Pack Code", "key", null, true, C2],
  ["DESCR", "Description", "text", null, true, "col-xl-4 col-md-8"],
  ["CAPACITY", "Capacity", "num", null, true, C2],
  ["UNIT", "Unit", "select", "units", true, C3],
  ["STATUS", "Status", "select", "statuses", true, C2],
];

/* EPP > Packing (menu packing.php): BCS_PACKING, each packing's capacity in a unit of measure. */
const EppPacking = ({ entry }) => (
  <EppCodeMaster entry={entry} screen="packing" title="Packing" what="Packing" fields={FIELDS} />
);

export default EppPacking;
