import EppAcctCtrl from "./EppAcctCtrl";

/* EPP > Accounts > Transaction Setup > IBCA Payment (old ibca_pay_ctrl.php). */
const EppIbcaPayCtrl = ({ entry }) => <EppAcctCtrl entry={entry} kind="pay" />;

export default EppIbcaPayCtrl;
