import TermsPage from "./TermsPage";

// [name, label, type, optionsKey, required, col], as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["CR_TERM", "Credit Term Code", "text", null, true],
      ["SH_DESCR", "Short Description", "text", null, true],
      null,
      ["DESCR", "Description", "textarea", null, true, "col-xl-6 col-md-8"],
      null,
      ["CR_DAYS", "Credit Days", "number"],
    ],
  },
];

/* EPP > System > Terms > Credit Terms (old credit_terms.php, BCS_CREDIT_TERMS). Saving keeps it Active, as before. */
const EppCreditTerms = (props) => (
  <TermsPage
    {...props}
    kind="credit"
    noun="Credit Term"
    codeField="CR_TERM"
    nameField="DESCR"
    sections={SECTIONS}
    tableTitle="Credit Terms"
    sizesTable="BCS_CREDIT_TERMS"
    newNote="Enter a new credit term code; it can't be changed later."
  />
);

export default EppCreditTerms;
