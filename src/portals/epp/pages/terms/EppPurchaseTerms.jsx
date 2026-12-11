import TermsPage from "./TermsPage";

// [name, label, type, optionsKey, required, col], as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["TERM_CODE", "Term Code", "text", null, true],
      ["TERM_TYPE", "Term Type", "select", "termTypes"],
      null,
      ["DESCR", "Description", "textarea", null, true, "col-xl-6 col-md-8"],
      null,
      ["PRINT_YN", "Print Default", "select", "yesNo", true],
      ["STATUS", "Status", "select", "statuses", true],
    ],
  },
];

/* EPP > System > Terms > Purchase Terms (old purchase_terms.php, BCS_PURCHASE_TERMS). */
const EppPurchaseTerms = (props) => (
  <TermsPage
    {...props}
    kind="purchase"
    noun="Purchase Term"
    codeField="TERM_CODE"
    nameField="DESCR"
    sections={SECTIONS}
    tableTitle="Purchase Terms"
    sizesTable="BCS_PURCHASE_TERMS"
    newNote="Enter a new term code; it can't be changed later."
  />
);

export default EppPurchaseTerms;
