import { getSupplier, getSupplierSetup } from "../../services/eppSupplierService";
import VendorMasterPage from "./common/VendorMasterPage";
import SupplierBasic from "./supplier/SupplierBasic";
import { ItemsTab, SitesTab } from "./supplier/SupplierTabs";
import "../../header/eppHeader.css";

// [key, label, icon, list counted on the tab]
const TABS = [
  ["basic", "Basic Info", "ti ti-id"],
  ["site", "Site Supplier", "ti ti-building-store", "sites"],
  ["items", "Supplier Items", "ti ti-package"],
];

/*
 * EPP > System > Vendor Master > Supplier (old supplier.php): Basic Info, Site Supplier and
 * Supplier Items (BCS_SUPPLIER, BCS_SITE_SUPPLIER, BCS_SUPP_SITE_ITEM). The page frame, picker
 * and approval are VendorMasterPage's. `task` / onTaskChange: opened from a task.
 */
const EppSupplier = ({ entry, task, onTaskChange }) => (
  <VendorMasterPage
    authKind="supplier"
    logScreen="supplier"
    entry={entry}
    task={task}
    onTaskChange={onTaskChange}
    noun="Supplier"
    loadSetup={getSupplierSetup}
    loadRecord={getSupplier}
    listKey="suppliers"
    nameField="SUPP_NAME"
    tabs={TABS}
    newNote="Save the basic info first; the supplier code is generated for your EPP site. Then add its sites and items. When it is complete, send the supplier for authorization."
    renderTab={({ tab, record, isNew, setup, readOnly, onChanged, onCancel }) => {
      if (tab === "basic") {
        return (
          <SupplierBasic
            key={isNew ? "new" : `${record.code}/${record.changedOn}/${record.status}`}
            supplier={isNew ? null : record}
            setup={setup}
            readOnly={readOnly}
            onSaved={(data) => onChanged(data.supplier, data.suppliers)}
            onCancel={onCancel}
          />
        );
      }
      if (!record) return null;
      if (tab === "site") return <SitesTab supplier={record} setup={setup} readOnly={readOnly} onChanged={onChanged} />;
      if (tab === "items")
        return <ItemsTab supplier={record} setup={setup} readOnly={readOnly} onChanged={onChanged} />;
      return null;
    }}
  />
);

export default EppSupplier;
