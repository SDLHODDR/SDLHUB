import EppCodeTableScreen from "../system/codeTable/EppCodeTableScreen";

// Production > Masters > Location (edit_location.php; old location.php, "Location Maintenance"): the stock locations.
const EppLocation = ({ entry }) => (
  <EppCodeTableScreen kind="location" entry={entry} defaultTitle="Location" recentFirst />
);

export default EppLocation;
