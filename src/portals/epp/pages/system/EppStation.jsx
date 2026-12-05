import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";

// System > Masters > Station (old station.php, "Station Maintenance").
const EppStation = ({ entry }) => <EppCodeTableScreen kind="station" entry={entry} defaultTitle="Station" />;

export default EppStation;
