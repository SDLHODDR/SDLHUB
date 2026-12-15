import {
  getSalesPerson,
  getSalesPersonCctrs,
  getSalesPersonSetup,
  saveSalesPerson,
} from "../../services/eppSalesPersonService";
import VendorMasterPage from "./common/VendorMasterPage";
import VendorBasicForm from "./common/VendorBasicForm";

const TABS = [["basic", "Basic Info", "ti ti-id"]]; // one form, as the old page

// [name, label, type, optionsKey, required, col] by section, as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["SP_NAME", "Person Name", "text", null, true, "col-md-4"],
      ["CHQ_NAME", "Cheque Name", "text", null, false, "col-md-4"],
    ],
  },
  {
    title: "Address",
    icon: "ti ti-map-pin",
    fields: [
      ["ADDR1", "Address 1", "text", null, true, "col-md-4"],
      ["ADDR2", "Address 2", "text", null, false, "col-md-4"],
      ["ADDR3", "Address 3", "text", null, false, "col-md-4"],
      ["CITY", "City", "text", null, true],
      ["STATE_CODE", "State", "select", "states"],
      ["PIN", "Pin Code", "text"],
      null,
      ["TELE1", "Telephone 1", "text", null, true],
      ["TELE2", "Telephone 2", "text"],
      ["TELE3", "Telephone 3", "text"],
    ],
  },
  {
    title: "A/c Information",
    icon: "ti ti-building-bank",
    fields: [
      ["BANK_NAME", "Bank Name", "text"],
      ["BRANCH_NAME", "Branch Name", "text"],
      ["AC_NO", "A/c No", "text"],
      ["IFSC_NO", "IFSC No", "text"],
      ["ACCT_CODE_AP", "A/c Payable", "select", "accounts", true],
      ["CCTR_CODE_AP", "Cost Center Payable", "select", "cctrAp", true],
      ["ACCT_CODE_AP_ADV", "A/c Advance", "select", "accounts"],
      ["CCTR_CODE_AP_ADV", "Cost Center Advance", "select", "cctrAdv"],
    ],
  },
  {
    title: "Other Details",
    icon: "ti ti-list-details",
    fields: [
      ["CONT_PERS", "Contact Person", "text"],
      ["PAN_NO", "Pan No", "text"],
      ["SITE_CODE", "Site", "multi", "userSites"],
      ["EMAIL_ADDR", "Email Id", "email"],
    ],
  },
];
const CCTR = { ACCT_CODE_AP: ["CCTR_CODE_AP", "cctrAp"], ACCT_CODE_AP_ADV: ["CCTR_CODE_AP_ADV", "cctrAdv"] };

/*
 * EPP > System > Vendor Master > Sales Person (old sales_person.php): one form
 * (BCS_SALES_PERS) with its sites (Site: your sites). The page frame, picker and approval are
 * VendorMasterPage's. `task` / onTaskChange: opened from a task.
 */
const EppSalesPerson = ({ entry, task, onTaskChange }) => (
  <VendorMasterPage
    authKind="salesPerson"
    logScreen="sales_person"
    entry={entry}
    task={task}
    onTaskChange={onTaskChange}
    noun="Sales Person"
    loadSetup={getSalesPersonSetup}
    loadRecord={getSalesPerson}
    listKey="salesPersons"
    nameField="SP_NAME"
    tabs={TABS}
    newNote="The sales person code is generated when you save. When it is complete, send the sales person for authorization."
    renderTab={({ record, isNew, setup, readOnly, onChanged, onCancel }) => (
      <VendorBasicForm
        key={isNew ? "new" : `${record.code}/${record.changedOn}/${record.status}`}
        noun="Sales Person"
        record={isNew ? null : record}
        setup={setup}
        readOnly={readOnly}
        sections={SECTIONS}
        cctr={CCTR}
        sizesTable="BCS_SALES_PERS"
        loadCctr={getSalesPersonCctrs}
        save={(values) => saveSalesPerson(isNew ? "" : record.code, values)}
        onSaved={(data) => onChanged(data.salesPerson, data.salesPersons)}
        onCancel={onCancel}
      />
    )}
  />
);

export default EppSalesPerson;
