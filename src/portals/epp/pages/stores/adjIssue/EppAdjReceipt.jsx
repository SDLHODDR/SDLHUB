import EppAdjIssue from "./EppAdjIssue";

/*
 * EPP > Stores > Transaction > Adjustment Receipt (old adj_receipt.php): the Adjustment Issue page as a receipt.
 * Opened from the "ar_conf" task (`task`): that receipt, read-only, with Authorize / Reject.
 */
const EppAdjReceipt = (props) => <EppAdjIssue {...props} type="R" />;

export default EppAdjReceipt;
