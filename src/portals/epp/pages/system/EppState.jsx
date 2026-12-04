import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";

// System > Masters > State (old state.php, "State Maintenance").
const EppState = ({ entry }) => <EppCodeTableScreen kind="state" entry={entry} defaultTitle="State" />;

export default EppState;
