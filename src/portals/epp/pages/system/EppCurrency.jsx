import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";

// System > Masters > Currency (old currency.php, "Currency Maintenance").
const EppCurrency = ({ entry }) => <EppCodeTableScreen kind="currency" entry={entry} defaultTitle="Currency" />;

export default EppCurrency;
