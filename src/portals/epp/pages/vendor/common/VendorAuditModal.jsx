import { useEffect, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { getVendorAuditLog } from "../../../services/eppVendorAuditService";
import EppModal from "../../../components/common/EppModal";
import EppTabs from "../../../components/common/EppTabs";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";

const OP_BADGE = { Insert: "bg-success", Update: "bg-info", Delete: "bg-danger" };
const nowrap = { whiteSpace: "nowrap" };

const COLUMNS = [
  { field: "on", header: "Change On", style: { width: "165px", ...nowrap } },
  { field: "by", header: "Change By", body: (r) => r.by || "-", style: { width: "170px" } },
  { field: "column", header: "Column", body: (r) => r.column || "-", style: { width: "170px" } },
  { field: "oldValue", header: "Old Value", body: (r) => r.oldValue || <span className="text-muted">-</span> },
  { field: "newValue", header: "New Value", body: (r) => r.newValue || <span className="text-muted">-</span> },
  {
    field: "operation",
    header: "Operation",
    body: (r) => <Badge text={r.operation} className={OP_BADGE[r.operation] || "bg-secondary"} />,
    style: { width: "100px" },
  },
];

/*
 * Vendor masters: "Last Update" (old audit_log_details.php) - the open record's logged changes, one tab per
 * audited table of the page's audit group (set up on System > Masters > Audit Log), latest first.
 *   kind   customer | supplier | transporter | bank | salesPerson;  code / title: the open record
 */
const VendorAuditModal = ({ kind, code, title, onClose }) => {
  const [data, setData] = useState(null); // { group, tabs }
  const [tab, setTab] = useState("");

  useEffect(() => {
    let active = true;
    getVendorAuditLog(kind, code)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the changes.");
        if (!active) return;
        setData(res.data);
        setTab(res.data.tabs?.[0]?.table || "");
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load last update", fallback: "Unable to load the changes." });
        setData({ group: "", tabs: [] });
      });
    return () => {
      active = false;
    };
  }, [kind, code]);

  const open = data?.tabs.find((t) => t.table === tab);

  return (
    <EppModal title="Last Update" subtitle={title} size="xl" onClose={onClose}>
      {data === null ? (
        <SDLPageLoader />
      ) : !data.tabs.length ? (
        <p className="text-muted text-center my-3">
          Changes to this page aren't audited. Set up its columns on System &gt; Masters &gt; Audit Log.
        </p>
      ) : (
        <EppTabs
          tabs={data.tabs.map((t) => ({ key: t.table, label: t.description, count: t.rows.length }))}
          active={tab}
          onChange={setTab}
        >
          {open && (
            <>
              <SDLDataTable
                data={open.rows}
                columns={COLUMNS}
                paginator={open.rows.length > 25}
                rows={25}
                tableStyle={{ minWidth: "900px" }}
                emptyMessage="No changes found."
              />
              {open.limited && <p className="text-muted small mt-2 mb-0">Showing the latest 500 changes.</p>}
            </>
          )}
        </EppTabs>
      )}
    </EppModal>
  );
};

export default VendorAuditModal;
