import {
  getTransporter,
  getTransporterCctrs,
  getTransporterSetup,
  saveTransporter,
} from "../../services/eppTransporterService";
import VendorMasterPage from "./common/VendorMasterPage";
import VendorBasicForm from "./common/VendorBasicForm";

const TABS = [["basic", "Basic Info", "ti ti-id"]]; // one form, as the old page

// [name, label, type, optionsKey, required, col] by section, as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["TRAN_NAME", "Name", "text", null, true, "col-md-6"],
      ["CHQ_NAME", "Cheque Name", "text", null, false, "col-md-3"],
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
      ["AC_BRANCH_NAME", "Branch Name", "text"],
      ["AC_NO", "A/c No", "text"],
      ["AC_IFSC_NO", "IFSC Code", "text"],
      ["ACCT_CODE_AP", "A/c Payable", "select", "accounts", true],
      ["CCTR_CODE_AP", "Cost Center Payable", "select", "cctrAp", true],
      ["ACCT_CODE_ADV", "A/c Advance", "select", "accounts"],
      ["CCTR_CODE_ADV", "Cost Center Advance", "select", "cctrAdv"],
    ],
  },
  {
    title: "Other Details",
    icon: "ti ti-list-details",
    fields: [
      ["CONT_PERSON", "Contact Person", "text", null, true],
      ["PAN_NO", "PAN No", "text"],
      ["GST_NO", "GST No", "text"],
      ["CR_TERM", "Credit Term", "select", "creditTerms"],
      ["EMAIL_ADDR", "Email Id", "email"],
      ["SITE_CODE", "Site", "multi", "userSites", false, "col-xl-6 col-md-8"],
    ],
  },
];
const CCTR = { ACCT_CODE_AP: ["CCTR_CODE_AP", "cctrAp"], ACCT_CODE_ADV: ["CCTR_CODE_ADV", "cctrAdv"] };

/*
 * EPP > System > Vendor Master > Transporter (old transporter.php): one form (BCS_TRANSPORTER)
 * with the sites it serves (Site: your sites). The page frame, picker and approval are
 * VendorMasterPage's. `task` / onTaskChange: opened from a task.
 */
const EppTransporter = ({ entry, task, onTaskChange }) => (
  <VendorMasterPage
    authKind="transporter"
    logScreen="transporter"
    entry={entry}
    task={task}
    onTaskChange={onTaskChange}
    noun="Transporter"
    loadSetup={getTransporterSetup}
    loadRecord={getTransporter}
    listKey="transporters"
    nameField="TRAN_NAME"
    tabs={TABS}
    newNote="The transporter code is generated when you save. When it is complete, send the transporter for authorization."
    renderTab={({ record, isNew, setup, readOnly, onChanged, onCancel }) => (
      <VendorBasicForm
        key={isNew ? "new" : `${record.code}/${record.changedOn}/${record.status}`}
        noun="Transporter"
        record={isNew ? null : record}
        setup={setup}
        readOnly={readOnly}
        sections={SECTIONS}
        cctr={CCTR}
        sizesTable="BCS_TRANSPORTER"
        loadCctr={getTransporterCctrs}
        save={(values) => saveTransporter(isNew ? "" : record.code, values)}
        onSaved={(data) => onChanged(data.transporter, data.transporters)}
        onCancel={onCancel}
      />
    )}
  />
);

export default EppTransporter;
