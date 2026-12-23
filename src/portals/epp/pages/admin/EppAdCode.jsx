import TermsPage from "../terms/TermsPage";

// [name, label, type, optionsKey, required, col], as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["AD_CODE", "Ad Code", "text", null, true],
      ["DESCR", "Description", "text", null, true],
      ["SEQ_NO", "Sequence No", "number"],
      null,
      ["RND_OFF", "Round Off", "select", "roundOffs", true],
      ["RND_TO", "Round To", "number"],
      ["AD_TYPE", "Type", "select", "adTypes", true],
      null,
      ["PAYABLE", "Calculation Type", "select", "payables", true],
      ["SLAB_OPTION", "Slab", "select", "slabOptions", true],
      ["COST_COMPANY", "Company Cost", "select", "yesNo", true],
      null,
      ["RES_FORMULA", "Result Formula", "formulaArea", null, false, "col-xl-9 col-md-12"],
      null,
      ["POST_YN", "Posting", "select", "yesNo", true],
      ["ACCT_CODE_SAL", "A/c", "select", "accounts"],
      ["CCTR_CODE_SAL", "Cost Centers", "select", "cctrSal"],
    ],
  },
];
const CCTR = { ACCT_CODE_SAL: ["CCTR_CODE_SAL", "cctrSal"] };

/*
 * EPP > Admin > Masters > AD Code (old allow_dedctn.php, BCS_ALLW_DEDN): allowances and
 * deductions. The A/c and cost centre are required when Posting is YES (checked on save).
 */
const EppAdCode = (props) => (
  <TermsPage
    {...props}
    kind="adcode"
    noun="AD Code"
    codeField="AD_CODE"
    nameField="DESCR"
    sections={SECTIONS}
    tableTitle="AD Codes"
    cctr={CCTR}
    sizesTable="BCS_ALLW_DEDN"
    newNote="Enter a new AD code; it can't be changed later. A/c and Cost Centers are needed when Posting is YES."
  />
);

export default EppAdCode;
