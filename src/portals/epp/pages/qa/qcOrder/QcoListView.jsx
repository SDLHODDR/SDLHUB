import Badge from "../../../../../shared/components/Badge";
import { getQcOrderMonth } from "../../../services/eppQcOrderService";
import { showDate } from "../../attendance/attendanceUtils";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { QCO_STATUS_BADGE } from "./qcOrderUtils";

const COLUMNS = [
  {
    field: "date",
    header: "Date",
    sortable: true,
    className: "text-nowrap",
    style: { width: "115px" },
    body: (r) => showDate(r.date) || "-",
  },
  { field: "no", header: "QC Order", sortable: true, style: { width: "120px" } },
  { field: "receiptNo", header: "Receipt", body: (r) => `${r.typeText} ${r.receiptNo}`, style: { width: "170px" } },
  { field: "item", header: "Item", sortable: true },
  { field: "lotNo", header: "Lot No", style: { width: "130px" }, body: (r) => r.lotNo || "-" },
  {
    field: "quantity",
    header: "Quantity",
    className: "text-end",
    alignHeader: "right",
    style: { width: "110px" },
  },
  {
    field: "status",
    header: "Status",
    sortable: true,
    style: { width: "170px" },
    body: (r) => <Badge text={r.statusText} className={QCO_STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

/* The company's QC orders of a month, in place of the form. */
const QcoListView = ({ onOpen }) => (
  <PurchaseMonthList
    fetchMonth={getQcOrderMonth}
    columns={COLUMNS}
    dataKey="no"
    noun="QC order(s)"
    emptyMessage="No QC orders in this month."
    onOpen={(r) => onOpen(r.no)}
    viewOnly={() => true}
  />
);

export default QcoListView;
