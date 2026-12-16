import Badge from "../../../../../shared/components/Badge";
import { getWorkOrderMonth } from "../../../services/eppWorkOrderService";
import { showDate } from "../../attendance/attendanceUtils";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { WO_STATUS_BADGE } from "./workOrderUtils";

const date = (field, header) => ({
  field,
  header,
  sortable: true,
  className: "text-nowrap",
  style: { width: "115px" },
  body: (r) => showDate(r[field]) || "-",
});

const COLUMNS = [
  { field: "workOrder", header: "Work Order", sortable: true, className: "fw-semibold", style: { width: "130px" } },
  date("date", "Date"),
  { field: "bom", header: "BOM", sortable: true },
  { field: "quantity", header: "Quantity", className: "text-end", alignHeader: "right", style: { width: "110px" } },
  { field: "unit", header: "Unit", className: "text-center", style: { width: "65px" } },
  date("dueDate", "Due Date"),
  date("relDate", "Release Date"),
  {
    field: "status",
    header: "Status",
    sortable: true,
    style: { width: "165px" },
    body: (r) => <Badge text={r.statusText} className={WO_STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

/* The site's work orders of a month, in place of the form. */
const WoListView = ({ type, onOpen }) => (
  <PurchaseMonthList
    fetchMonth={(month) => getWorkOrderMonth(type, month)}
    columns={COLUMNS}
    dataKey="workOrder"
    noun="work order(s)"
    emptyMessage="No work orders in this month."
    onOpen={(r) => onOpen(r.workOrder)}
    viewOnly={() => true}
  />
);

export default WoListView;
