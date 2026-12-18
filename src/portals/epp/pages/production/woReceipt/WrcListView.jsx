import Badge from "../../../../../shared/components/Badge";
import { getWoReceiptMonth } from "../../../services/eppWoReceiptService";
import { showDate } from "../../attendance/attendanceUtils";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { WRC_STATUS_BADGE } from "./woReceiptUtils";

const right = { className: "text-end", alignHeader: "right" };
const COLUMNS = [
  { field: "tranId", header: "Receipt No", sortable: true, style: { width: "140px" } },
  {
    field: "date",
    header: "Date",
    sortable: true,
    className: "text-nowrap",
    style: { width: "115px" },
    body: (r) => showDate(r.date) || "-",
  },
  { field: "workOrder", header: "Work Order", sortable: true, style: { width: "140px" } },
  { field: "item", header: "Item", sortable: true },
  { field: "lotNo", header: "Lot No", style: { width: "120px" }, body: (r) => r.lotNo || "-" },
  { field: "quantity", header: "Quantity", ...right, style: { width: "115px" } },
  { field: "unit", header: "Unit", className: "text-center", style: { width: "65px" } },
  { field: "rate", header: "Rate", ...right, style: { width: "105px" } },
  {
    field: "status",
    header: "Status",
    sortable: true,
    style: { width: "170px" },
    body: (r) => (
      <>
        <Badge text={r.statusText} className={WRC_STATUS_BADGE[r.status] || "bg-secondary"} />
        {r.final && <Badge text="Final" className="bg-info ms-1" />}
      </>
    ),
  },
];

/* The site's work order receipts of a month, in place of the form. */
const WrcListView = ({ onOpen }) => (
  <PurchaseMonthList
    fetchMonth={getWoReceiptMonth}
    columns={COLUMNS}
    dataKey="tranId"
    noun="receipt(s)"
    emptyMessage="No work order receipts in this month."
    onOpen={(r) => onOpen(r.tranId)}
    viewOnly={() => true}
  />
);

export default WrcListView;
