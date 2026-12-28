import EppMiscCrNote from "./EppMiscCrNote";

/* EPP > Accounts > Receipt > Misc Debit Note (old misc_dr_customer.php): the Misc Credit Note page as a debit note. */
const EppMiscDrNote = (props) => <EppMiscCrNote {...props} kind="D" />;

export default EppMiscDrNote;
