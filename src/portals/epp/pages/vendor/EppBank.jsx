import { getBank, getBankCctrs, getBankSetup, saveBank } from "../../services/eppBankService";
import VendorMasterPage from "./common/VendorMasterPage";
import VendorBasicForm from "./common/VendorBasicForm";

const TABS = [["basic", "Basic Info", "ti ti-id"]]; // one form, as the old page

// [account, cost centre, record list key, label]
const ACCOUNTS = [
  ["ACCT_CODE_BAL", "CCTR_CODE_BAL", "cctrBal", "Balance"],
  ["ACCT_CODE_BC", "CCTR_CODE_BC", "cctrBc", "Bank Charges"],
];

// [name, label, type, optionsKey, required, col] by section (a null ends the row).
const SECTIONS = [
  {
    title: "Bank Details",
    icon: "ti ti-building-bank",
    fields: [
      ["BANK_CODE", "Bank Code", "text", null, true],
      ["BANK_NAME", "Bank Name", "text", null, true],
      ["BRANCH_NAME", "Branch Name", "text", null, true],
      ["BANK_TYPE", "Bank Type", "select", "bankTypes"],
      ["AC_NO", "Account No", "text"],
      ["SITE_CODE", "Site Code", "select", "sites", true],
      ...ACCOUNTS.flatMap(([acct, cctr, key, label]) => [
        [acct, `A/c ${label}`, "select", "accounts", true],
        [cctr, `Cost Center ${label}`, "select", key, true],
      ]),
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
    title: "Other Details",
    icon: "ti ti-list-details",
    fields: [["GROUP_CODE", "Group Code", "select", "groups"]],
  },
];
const CCTR = Object.fromEntries(ACCOUNTS.map(([acct, cctr, key]) => [acct, [cctr, key]]));

// A bank set up with several sites before: the form changes one, the others are shown and kept.
const sectionsFor = (record) =>
  record?.otherSites?.length
    ? SECTIONS.map((section, i) =>
        i === 0
          ? { ...section, extra: () => <small>Also used by site {record.otherSites.join(", ")}</small> }
          : section,
      )
    : SECTIONS;

// The bank's own site stays selectable when it isn't one of your company's.
const setupFor = (setup, record) => {
  const site = record?.basic.SITE_CODE;
  const sites = setup.options?.sites || [];
  if (!site || sites.some((s) => s.value === site)) return setup;
  return { ...setup, options: { ...setup.options, sites: [...sites, { value: site, label: site }] } };
};

/*
 * EPP > System > Vendor Master > Bank (old bank.php): one form (BCS_BANK) with the site
 * that uses it (Site Code: your company's sites). The bank code is entered when adding, then fixed.
 * The page frame, picker and approval are VendorMasterPage's. `task` / onTaskChange: opened
 * from a task.
 */
const EppBank = ({ entry, task, onTaskChange }) => (
  <VendorMasterPage
    authKind="bank"
    logScreen="bank"
    entry={entry}
    task={task}
    onTaskChange={onTaskChange}
    noun="Bank"
    loadSetup={getBankSetup}
    loadRecord={getBank}
    listKey="banks"
    nameField="BANK_NAME"
    tabs={TABS}
    newNote="Enter a new bank code; it can't be changed later. When it is complete, send the bank for authorization."
    renderTab={({ record, isNew, setup, readOnly, onChanged, onCancel }) => (
      <VendorBasicForm
        key={isNew ? "new" : `${record.code}/${record.changedOn}/${record.status}`}
        noun="Bank"
        record={isNew ? null : record}
        setup={setupFor(setup, record)}
        readOnly={readOnly}
        sections={sectionsFor(record)}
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
