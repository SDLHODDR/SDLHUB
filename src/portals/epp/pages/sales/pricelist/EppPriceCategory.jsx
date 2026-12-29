import EppCodeTableScreen from "../../system/codeTable/EppCodeTableScreen";

// Sales > Pricelist > Pricelist Category (price_cat.php; old "Price Category Maintenance"): the pack categories.
const EppPriceCategory = ({ entry }) => (
  <EppCodeTableScreen kind="pricecat" entry={entry} defaultTitle="Pricelist Category" recentFirst />
);

export default EppPriceCategory;
