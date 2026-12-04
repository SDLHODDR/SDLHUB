import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";

// System > Masters > Country (old country.php, "Country Maintenance").
const EppCountry = ({ entry }) => <EppCodeTableScreen kind="country" entry={entry} defaultTitle="Country" />;

export default EppCountry;
