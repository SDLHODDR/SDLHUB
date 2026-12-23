import EppOpenBills from "./EppOpenBills";
import { useEppContextVersion } from "../setup/setupUtils";

/* EPP > Accounts > Op. Balance > Receivables (old receivables.php): see EppOpenBills. Starts again when the EPP site is changed. */
const EppReceivables = ({ entry }) => {
  const version = useEppContextVersion();
  return <EppOpenBills key={version} kind="rcv" entry={entry} />;
};

export default EppReceivables;
