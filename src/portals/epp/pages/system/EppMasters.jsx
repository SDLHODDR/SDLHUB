import EppLookupScreen from "./EppLookupScreen";

// System > Masters > Masters (old master.php): lookup tables with ID + description.
const EppMasters = ({ entry }) => <EppLookupScreen kind="master" entry={entry} defaultTitle="Masters" />;

export default EppMasters;
