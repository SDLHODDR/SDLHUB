import TermsPage from "../terms/TermsPage";

// [name, label, type, optionsKey, required, col], as the old page: four to a row.
const SECTIONS = [
  {
    fields: [
      ["LVE_CODE", "Leave Code", "select", "leaves", true],
      ["MAX_DAYS", "Days", "number", null, true],
      ["PAYABLE", "Payable", "select", "yesNo"],
      ["EARN_NEW", "New Year C/F", "select", "yesNo"],
      ["BAL_OPT", "Balance", "select", "yesNo"],
      ["LVE_CODE_CONVERT", "Convert To", "select", "leaves"],
      ["ENCASHABLE", "Encashable", "select", "yesNo"],
      ["MIN_ENCHBAL", "Minimum Encashable Balance", "number"],
      ["AD_CODE_ENCH", "A/c Encashable", "select", "adCodes"],
      ["MIN_ALLOWED", "Minimum Allow", "number"],
      ["MAX_ALLOWED", "Maximum Allow", "number"],
      ["MAX_ALLOWED_DAYS", "Maximum Time", "number"],
      ["AVAIL", "Available On", "select", "availOn"],
      ["AVAIL_LT", "Available After Months", "number"],
      ["ACCUMULATE", "Accumulate", "select", "yesNo"],
      ["ACCUMULATE_MONTHS", "Accumulate Days", "number"],
    ],
  },
];

/*
 * EPP > Admin > Masters > Leave (old leaves.php, BCS_FINENT_LEAVES): a leave's rules for the
 * login company. The leave is picked from the leave list when adding. Saving keeps it Active.
 */
const EppLeave = (props) => (
  <TermsPage
    {...props}
    kind="leave"
    noun="Leave"
    codeField="LVE_CODE"
    sections={SECTIONS}
    tableTitle="Leaves"
    sizesTable="BCS_FINENT_LEAVES"
    newNote="Pick a leave not yet set up for your company; it can't be changed later. To change a set-up leave, pick it from the list above; Cancel comes back to this empty form."
  />
);

export default EppLeave;
