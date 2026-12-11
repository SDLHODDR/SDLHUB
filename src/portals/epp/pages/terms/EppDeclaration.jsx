import TermsPage from "./TermsPage";

// [name, label, type, optionsKey, required, col], as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["TRAN_REF", "Transaction Reference", "select", "tranRefs", true],
      ["SITE_CODE", "Site Code", "select", "loginSite", true],
      null,
      ["DESCR", "Description", "textarea", null, true, "col-xl-6 col-md-8"],
      null,
      ["DEFAULT_PRINT", "Print Default", "select", "yesNo", true],
    ],
  },
];

/*
 * EPP > System > Terms > Declaration (old site_declaration.php, BCS_SITE_DECLARATION): the
 * declarations of your EPP site, numbered by the system. Saving keeps it Active, as before.
 */
const EppDeclaration = (props) => (
  <TermsPage
    {...props}
    kind="declaration"
    noun="Declaration"
    nameField="DESCR"
    sections={SECTIONS}
    tableTitle="Declarations"
    sizesTable="BCS_SITE_DECLARATION"
    newNote="Declarations are kept per site: the list shows your EPP site's declarations."
  />
);

export default EppDeclaration;
