import EppAcctCtrl from "./EppAcctCtrl";

/* EPP > Accounts > Transaction Setup > Fund Transfer (old fund_transfer_ctrl.php). */
const EppFundTransferCtrl = ({ entry }) => <EppAcctCtrl entry={entry} kind="fund" />;

export default EppFundTransferCtrl;
