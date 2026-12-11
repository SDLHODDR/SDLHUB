import { getBank, getBankCctrs, getBankSetup, saveBank } from "../../services/eppBankService";
import VendorMasterPage from "./common/VendorMasterPage";
import VendorBasicForm from "./common/VendorBasicForm";

const TABS = [["basic", "Basic Info", "ti ti-id"]]; // one form, as the old page

// [account, cost centre, record list key, label, required]: the old page's A/c Details pairs.
const ACCOUNTS = [
  ["ACCT_CODE_BAL", "CCTR_CODE_BAL", "cctrBal", "Balance", true],
  ["ACCT_CODE_BC", "CCTR_CODE_BC", "cctrBc", "Bank Charges", true],
  ["ACCT_CODE_CF_AP", "CCTR_CODE_CF_AP", "cctrCfAp", "Payable", true],
  ["ACCT_CODE_CF_AR", "CCTR_CODE_CF_AR", "cctrCfAr", "Receivable", true],
  ["ACCT_CODE_OD", "CCTR_CODE_OD", "cctrOd", "Over Draft", false],
  ["ACCT_CODE_CF", "CCTR_CODE_CF", "cctrCf", "Carry Forward", false],
];

// [name, label, type, optionsKey, required, col] by section, as the old page (a null ends the row).
const SECTIONS = [
  {
    fields: [
      ["BANK_CODE", "Bank Code", "text", null, true],
      ["BANK_NAME", "Bank Name", "text", null, true],
      ["BRANCH_NAME", "Branch Name", "text", null, true],
      ["BANK_TYPE", "Bank Type", "select", "bankTypes"],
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
      ["STATE_CODE", "State Code", "select", "states"],
      ["PIN", "Pin Code", "text"],
      null,
      ["TELE1", "Telephone 1", "text", null, true],
      ["TELE2", "Telephone 2", "text"],
      ["TELE3", "Telephone 3", "text"],
    ],
  },
  {
    title: "A/c Details",
    icon: "ti ti-building-bank",
    fields: ACCOUNTS.flatMap(([acct, cctr, key, label, required]) => [
      [acct, `A/c ${label}`, "select", "accounts", required],
      [cctr, `Cost Center ${label}`, "select", key, required],
    ]),
  },
  {
    title: "Other Details",
    icon: "ti ti-list-details",
    fields: [
      ["GROUP_CODE", "Group Code", "select", "groups"],
      ["AC_NO", "Account No", "text"],
      ["SITE_CODE", "Site", "multi", "sites", true, "col-xl-6 col-md-8"],
    ],
  },
];
const CCTR = Object.fromEntries(ACCOUNTS.map(([acct, cctr, key]) => [acct, [cctr, key]]));

/*
 * EPP > System > Vendor Master > Bank (old bank.php): one form (BCS_BANK) with the sites
 * that use it (Site: your company's sites). The bank code is entered when adding, then fixed.
 * The page frame, picker and approval are VendorMasterPage's. `task` / onTaskChange: opened
 * from a task.
 */
const EppBank = ({ entry, task, onTaskChange }) => (
  <VendorMasterPage
    auditKind="bank"
    entry={entry}
    task={task}
    onTaskChange={onTaskChange}
    noun="Bank"
    loadSetup={getBankSetup}
    loadRecord={getBank}
    listKey="banks"
    nameField="BANK_NAME"
    tabs={TABS}
    newNote="Enter a new bank code; it can't be changed later. Every save sends the bank for authorization."
    renderTab={({ record, isNew, setup, readOnly, onChanged, onCancel }) => (
      <VendorBasicForm
        key={isNew ? "new" : `${record.code}/${record.changedOn}/${record.status}`}
        noun="Bank"
        record={isNew ? null : record}
        setup={setup}
        readOnly={readOnly}
        sections={SECTIONS}
        cctr={CCTR}
        sizesTable="BCS_BANK"
        lockedWhenSaved={["BANK_CODE"]}
        loadCctr={getBankCctrs}
        save={(values) => saveBank(isNew ? "" : record.code, values)}
        onSaved={(data) => onChanged(data.bank, data.banks)}
        onCancel={onCancel}
      />
    )}
  />
);

export default EppBank;
