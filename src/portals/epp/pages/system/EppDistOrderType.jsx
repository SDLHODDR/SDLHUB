import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";

// System > Masters > Dist Order A/c Inst (old distorder_type.php, "Distribution Order Type").
const EppDistOrderType = ({ entry }) => (
  <EppCodeTableScreen kind="distorder" entry={entry} defaultTitle="Dist Order A/c Inst" />
);

export default EppDistOrderType;
