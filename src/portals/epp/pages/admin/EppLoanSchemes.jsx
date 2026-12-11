import TermsPage from "../terms/TermsPage";

// [name, label, type, optionsKey, required, col], as the old page: four to a row.
const SECTIONS = [
  {
    fields: [
      ["SCHEME_NO", "Scheme No", "text", null, true],
      ["DESCR", "Description", "text", null, true],
      ["SCHEME_TYPE", "Type", "text", null, true],
      ["INTEREST", "Interest(%)", "number", null, true],
      ["TERM", "Loan Terms", "number"],
      ["AD_CODE_DED", "Ad Code Loan", "select", "adCodes", true],
      ["AD_CODE_INT", "Ad Code Interest", "select", "adCodes"],
      ["INT_TERM", "Interest Terms", "select", "intTerms"],
      ["ACCT_CODE_LOAN", "Loan A/c", "select", "accounts"],
      ["CCTR_CODE_LOAN", "Loan Cost Center", "select", "cctrLoan"],
      ["ACCT_CODE_PAY", "Payable Account", "select", "accounts"],
      ["CCTR_CODE_PAY", "Payable Cost Center", "select", "cctrPay"],
      ["ACCT_CODE_PCHGS", "Process Charges A/c", "select", "accounts"],
      ["CCTR_CODE_PCHGS", "Process Charges Cost Center", "select", "cctrPchgs"],
      ["ADJUSTABLE", "Adjustable", "select", "yesNo"],
      ["ADJ_PERC", "Adjustable Percentage", "number"],
    ],
  },
];
const CCTR = {
  ACCT_CODE_LOAN: ["CCTR_CODE_LOAN", "cctrLoan"],
  ACCT_CODE_PAY: ["CCTR_CODE_PAY", "cctrPay"],
  ACCT_CODE_PCHGS: ["CCTR_CODE_PCHGS", "cctrPchgs"],
};

/* EPP > Admin > Masters > Loan Schemes (old loan_schemes.php, BCS_LOAN_SCHEME). Saving keeps it Active. */
const EppLoanSchemes = (props) => (
  <TermsPage
    {...props}
    kind="loanscheme"
    noun="Loan Scheme"
    codeField="SCHEME_NO"
    nameField="DESCR"
    sections={SECTIONS}
    tableTitle="Loan Schemes"
    cctr={CCTR}
    sizesTable="BCS_LOAN_SCHEME"
    newNote="Enter a new scheme no; it can't be changed later. To change a scheme, pick it from the list above; Cancel comes back to this empty form."
  />
);

export default EppLoanSchemes;
