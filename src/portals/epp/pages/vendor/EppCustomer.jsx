import { getCustomer, getCustomerSetup } from "../../services/eppCustomerService";
import VendorMasterPage from "./common/VendorMasterPage";
import CustomerBasic from "./customer/CustomerBasic";
import { AddressTab, EmailsTab, LinksTab, SitesTab } from "./customer/CustomerTabs";

// [key, label, icon, list counted on the tab]
const TABS = [
  ["basic", "Basic Info", "ti ti-id"],
  ["address", "Address", "ti ti-map-pin", "addresses"],
  ["site", "Site Customer", "ti ti-building-store", "sites"],
  ["email", "Email", "ti ti-mail", "emails"],
  ["link", "SO-PO-SO", "ti ti-arrows-exchange", "links"],
];
const LIST_TABS = { address: AddressTab, site: SitesTab, email: EmailsTab, link: LinksTab };

/*
 * EPP > System > Vendor Master > Customer (old customer.php): Basic Info, Address, Site
 * Customer, Email and SO-PO-SO (BCS_CUSTOMER and its tables). The page frame, picker and
 * approval are VendorMasterPage's. `task` / onTaskChange: opened from a task (EppTaskOpen).
 */
const EppCustomer = ({ entry, task, onTaskChange }) => (
  <VendorMasterPage
    authKind="customer"
    logScreen="customer"
    entry={entry}
    task={task}
    onTaskChange={onTaskChange}
    noun="Customer"
    loadSetup={getCustomerSetup}
    loadRecord={getCustomer}
    listKey="customers"
    nameField="CUST_NAME"
    tabs={TABS}
    newNote="Save the basic info first; the customer code is generated for your EPP site. Then add its addresses, sites, emails and SO-PO-SO links. When it is complete, send the customer for authorization."
    renderTab={({ tab, record, isNew, setup, readOnly, onChanged, onCancel }) => {
      if (tab === "basic") {
        return (
          <CustomerBasic
            key={isNew ? "new" : `${record.code}/${record.changedOn}/${record.status}`}
            customer={isNew ? null : record}
            setup={setup}
            readOnly={readOnly}
            onSaved={(data) => onChanged(data.customer, data.customers)}
            onCancel={onCancel}
          />
        );
      }
      const Tab = record && LIST_TABS[tab];
      return Tab ? <Tab customer={record} setup={setup} readOnly={readOnly} onChanged={onChanged} /> : null;
    }}
  />
);

export default EppCustomer;
