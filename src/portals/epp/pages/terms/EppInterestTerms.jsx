import TermsPage from "./TermsPage";

// [name, label, type, optionsKey, required, col], as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["INT_TERM", "Interest Term", "text", null, true],
      ["DESCR", "Description", "text", null, true, "col-xl-6 col-md-8"],
      null,
      ["CAL_BASE", "Cal Base", "select", "calBases", true],
      ["CAL_PERIOD", "Cal Period", "select", "calPeriods", true],
      ["ACCT_CODE_INT", "A/C Code Interest", "select", "accounts"],
      ["CCTR_CODE_INT", "Cost Center Code Interest", "select", "cctrInt"],
      ["INT_TYPE", "Type", "select", "intTypes"],
      ["INT_DAYS", "Interest Days", "number"],
    ],
  },
];
const CCTR = { ACCT_CODE_INT: ["CCTR_CODE_INT", "cctrInt"] };

/* EPP > System > Terms > Interest Terms (old interest_terms.php, BCS_INTEREST_TERM). Saving keeps it Active, as before. */
const EppInterestTerms = (props) => (
  <TermsPage
    {...props}
    kind="interest"
    noun="Interest Term"
    codeField="INT_TERM"
    nameField="DESCR"
    sections={SECTIONS}
    tableTitle="Interest Terms"
    cctr={CCTR}
    sizesTable="BCS_INTEREST_TERM"
    newNote="Enter a new interest term; it can't be changed later."
  />
);

export default EppInterestTerms;
