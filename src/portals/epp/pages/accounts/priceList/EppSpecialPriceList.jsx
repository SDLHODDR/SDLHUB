import EppPriceList from "./EppPriceList";

/* EPP > Accounts > Masters > Special Price List (old price_list_special.php): the Price List page for special lists. */
const EppSpecialPriceList = ({ entry }) => <EppPriceList entry={entry} kind="special" />;

export default EppSpecialPriceList;
