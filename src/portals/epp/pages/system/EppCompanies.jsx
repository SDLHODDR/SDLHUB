import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";

// System > FinEnt Master > Companies (old finent.php, "Company Maintenance").
const EppCompanies = ({ entry }) => <EppCodeTableScreen kind="finent" entry={entry} defaultTitle="Company" />;

export default EppCompanies;
