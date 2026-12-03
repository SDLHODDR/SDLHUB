import EppLookupScreen from "./EppLookupScreen";

// System > Masters > Master Code (old master_code.php): lookup tables with ID + code + description.
const EppMasterCodes = ({ entry }) => <EppLookupScreen kind="code" entry={entry} defaultTitle="Master Code" />;

export default EppMasterCodes;
