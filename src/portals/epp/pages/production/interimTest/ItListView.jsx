import Badge from "../../../../../shared/components/Badge";
import { getInterimTestMonth } from "../../../services/eppInterimTestService";
import { showDate } from "../../attendance/attendanceUtils";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { IT_STATUS_BADGE } from "./interimTestUtils";

const COLUMNS = [
  {
    field: "date",
    header: "Date",
    sortable: true,
    className: "text-nowrap",
    style: { width: "115px" },
    body: (r) => showDate(r.date) || "-",
  },
  { field: "workOrder", header: "Work Order", sortable: true, style: { width: "150px" } },
  { field: "requestFor", header: "Request For", sortable: true },
  { field: "stage", header: "Stage", sortable: true },
  { field: "dest", header: "Domestic/Export", style: { width: "140px" } },
  { field: "arNo", header: "AR No", style: { width: "120px" }, body: (r) => r.arNo || "-" },
  {
    field: "status",
    header: "Status",
    sortable: true,
    style: { width: "165px" },
    body: (r) => <Badge text={r.statusText} className={IT_STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

/* The site's interim tests of a month, in place of the form. */
const ItListView = ({ onOpen }) => (
  <PurchaseMonthList
    fetchMonth={getInterimTestMonth}
    columns={COLUMNS}
    dataKey="id"
    noun="interim test(s)"
    emptyMessage="No interim tests in this month."
    onOpen={(r) => onOpen(r.id)}
    viewOnly={(r) => r.status !== "N"}
  />
);

export default ItListView;
