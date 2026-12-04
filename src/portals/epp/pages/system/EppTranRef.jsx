import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";

// System > Masters > Transaction Reference (old tran_ref.php).
const EppTranRef = ({ entry }) => (
  <EppCodeTableScreen kind="tranref" entry={entry} defaultTitle="Transaction Reference" />
);

export default EppTranRef;
