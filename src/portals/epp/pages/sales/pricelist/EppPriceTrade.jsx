import EppCodeMaster from "../../item/EppCodeMaster";

const C3 = "col-xl-3 col-md-4 col-sm-6";

// As the old page's form: Description, Capacity, Unit, Pack Code (+ Status, as Item > Packing). See EppPacking.
const FIELDS = [
  ["DESCR", "Description", "text", null, true, C3],
  ["CAPACITY", "Capacity", "num", null, true, C3],
  ["UNIT", "Unit", "select", "units", true, C3],
  ["PACK_CODE", "Pack Code", "key", null, true, C3],
  ["STATUS", "Status", "select", "statuses", true, C3],
];

/*
 * Sales > Pricelist > Pricelist Trades (price_trade.php; old "Units"): the packings (BCS_PACKING) the pricelist packs
 * are made from - the same list as Item > Packing, opened from this menu.
 */
const EppPriceTrade = ({ entry }) => (
  <EppCodeMaster entry={entry} screen="pricetrade" title="Pricelist Trades" what="Trade" fields={FIELDS} />
);

export default EppPriceTrade;
