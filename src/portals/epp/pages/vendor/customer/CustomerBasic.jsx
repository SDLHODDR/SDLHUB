import { getCustomerOptions, saveCustomer } from "../../../services/eppCustomerService";
import VendorBasicForm from "../common/VendorBasicForm";

// [name, label, type, optionsKey, required, col], by section, in the old page's order. Options
// keys are setup.options lists; "cctrAr" is loaded for the chosen account. (The advance
// account / cost centre the old page hid are kept as they are.)
const SECTIONS = [
  {
    fields: [
      ["CUST_NAME", "Customer Name", "text", null, true, "col-md-5"],
      ["CHQ_NAME", "Cheque Name", "text", null, false, "col-md-4"],
      ["CUST_TYPE", "Customer Type", "select", "custTypes", true, "col-md-3"],
      ["LEGAL_NAME", "Legal Name", "text", null, true, "col-md-5"],
    ],
  },
  {
    title: "A/c Information",
    icon: "ti ti-building-bank",
    fields: [
      ["BANK_NAME", "Bank Name", "text"],
      ["AC_BRANCH_NAME", "Branch Name", "text"],
      ["AC_NO", "A/c No", "text"],
      ["AC_IFSC_NO", "IFSC Code", "text"],
      ["ACCT_CODE_AR", "A/c Code Receivable", "select", "accounts", true],
      ["CCTR_CODE_AR", "Cost Center Receivable", "select", "cctrAr"],
      ["BUS_TYPE", "Business Type", "select", "busTypes"],
      ["BUS_SINCE", "Business Since", "date"],
      ["SUPPLY_TYPE", "Supply Type", "select", "supplyTypes"],
    ],
  },
  {
    title: "Other Details",
    icon: "ti ti-list-details",
    fields: [
      ["CONT_PERS", "Contact Person", "text"],
      ["CONT_PERS_TELE1", "Telephone No", "text"],
      ["EMAIL_ADDR", "Email", "email"],
      ["PAN_NO", "Pan No", "text"],
      ["CR_TERM", "Credit Terms", "select", "creditTerms"],
      ["BLACK_LISTED", "Black List", "select", "yesNo"],
      ["BLACK_LISTED_DATE", "Black List Date", "date"],
      ["TAX_TYPE", "Tax Type", "select", "taxTypes"],
      ["EMP_CODE", "Concern HO Manager", "select", "employees"],
      ["PARTY_CODE_SFM", "SFM Code", "text", null, true],
    ],
  },
];
const CCTR = { ACCT_CODE_AR: ["CCTR_CODE_AR", "cctrAr"], ACCT_CODE_ADV: ["CCTR_CODE_ADV", "cctrAdv"] };

/*
 * Basic Info of a customer (or of a new one: `customer` null), laid out as the old page.
 * Saving doesn't send the customer for authorization (VendorMasterPage does). onSaved(data) gets { customer, customers }.
 */
const CustomerBasic = ({ customer, setup, readOnly, onSaved, onCancel }) => (
  <VendorBasicForm
    noun="Customer"
    record={customer}
    setup={setup}
    readOnly={readOnly}
    sections={SECTIONS}
    cctr={CCTR}
    blackList={["BLACK_LISTED", "BLACK_LISTED_DATE"]}
    sizesTable="BCS_CUSTOMER"
    loadCctr={(acct) => getCustomerOptions("cctr", { acct })}
    save={(values) => saveCustomer("basic", customer?.code || "", values)}
    onSaved={onSaved}
    onCancel={onCancel}
  />
);

export default CustomerBasic;
