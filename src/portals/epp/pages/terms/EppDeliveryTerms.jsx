import TermsPage from "./TermsPage";

// [name, label, type, optionsKey, required, col], as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["DLV_TERM", "Delivery Term Code", "text", null, true],
      ["INSURED", "Insured", "select", "yesNo", true],
      null,
      ["DESCR", "Description", "textarea", null, true, "col-xl-6 col-md-8"],
      null,
      ["INS_REQD", "Ins Required", "select", "yesNo", true],
      ["FRT_REQD", "FRT Required", "select", "yesNo", true],
    ],
  },
];

/* EPP > System > Terms > Delivery Terms (old delivery_terms.php, BCS_DELIVERY_TERMS). Saving keeps it Active, as before. */
const EppDeliveryTerms = (props) => (
  <TermsPage
    {...props}
    kind="delivery"
    noun="Delivery Term"
    codeField="DLV_TERM"
    nameField="DESCR"
    sections={SECTIONS}
    tableTitle="Delivery Terms"
    sizesTable="BCS_DELIVERY_TERMS"
    newNote="Enter a new delivery term code; it can't be changed later."
  />
);

export default EppDeliveryTerms;
