import EppOpenBills from "./EppOpenBills";
import { useEppContextVersion } from "../setup/setupUtils";

/* EPP > Accounts > Op. Balance > Payables (old paybles.php): see EppOpenBills. Starts again when the EPP site is changed. */
const EppPayables = ({ entry }) => {
  const version = useEppContextVersion();
  return <EppOpenBills key={version} kind="pay" entry={entry} />;
};

export default EppPayables;
