import Badge from "../../../../../shared/components/Badge";
import { getWoContractMonth } from "../../../services/eppWoContractService";
import { showDate } from "../../attendance/attendanceUtils";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { WC_STATUS_BADGE } from "./woContractUtils";

const COLUMNS = [
  {
    field: "date",
    header: "Date",
    sortable: true,
    className: "text-nowrap",
    style: { width: "115px" },
    body: (r) => showDate(r.date) || "-",
  },
  { field: "refOrder", header: "Reference Order", sortable: true },
  { field: "supplier", header: "Supplier", sortable: true },
  { field: "bom", header: "BOM", sortable: true },
  { field: "quantity", header: "Process Qty", className: "text-end", alignHeader: "right", style: { width: "115px" } },
  { field: "unit", header: "Unit", className: "text-center", style: { width: "65px" } },
  { field: "workOrder", header: "Work Order", style: { width: "130px" }, body: (r) => r.workOrder || "-" },
  {
    field: "status",
    header: "Status",
    sortable: true,
    style: { width: "165px" },
    body: (r) => <Badge text={r.statusText} className={WC_STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

/* The site's work orders (contract) of a month, in place of the form. */
const WcListView = ({ onOpen }) => (
  <PurchaseMonthList
    fetchMonth={getWoContractMonth}
    columns={COLUMNS}
    dataKey="id"
    noun="work order(s)"
    emptyMessage="No work orders (contract) in this month."
    onOpen={(r) => onOpen(r.id)}
    viewOnly={(r) => r.status !== "N"}
  />
);

export default WcListView;
