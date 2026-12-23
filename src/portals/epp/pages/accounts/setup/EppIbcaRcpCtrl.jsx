import EppAcctCtrl from "./EppAcctCtrl";

/* EPP > Accounts > Transaction Setup > IBCA Receipt (old ibca_rcp_ctrl.php). */
const EppIbcaRcpCtrl = ({ entry }) => <EppAcctCtrl entry={entry} kind="rcp" />;

export default EppIbcaRcpCtrl;
