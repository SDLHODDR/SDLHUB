import EppCodeTableScreen from "../../system/codeTable/EppCodeTableScreen";

// Accounts > Asset > Asset Location (asset_location.php): where assets are kept; new ones at the EPP site chosen.
const EppAssetLocation = ({ entry }) => (
  <EppCodeTableScreen kind="assetloc" entry={entry} defaultTitle="Asset Location" recentFirst />
);

export default EppAssetLocation;
