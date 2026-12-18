import Badge from "../../../../../shared/components/Badge";
import { getAdhocReqMonth } from "../../../services/eppAdhocReqService";
import { showDate } from "../../attendance/attendanceUtils";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { AR_STATUS_BADGE } from "./adhocReqUtils";

const COLUMNS = [
  { field: "id", header: "Request No", sortable: true, style: { width: "115px" } },
  {
    field: "date",
    header: "Date",
    sortable: true,
    className: "text-nowrap",
    style: { width: "115px" },
    body: (r) => showDate(r.date) || "-",
  },
  { field: "workOrder", header: "Work Order", sortable: true, style: { width: "150px" } },
  { field: "remarks", header: "Remark" },
  { field: "items", header: "Items", className: "text-end", alignHeader: "right", style: { width: "80px" } },
  {
    field: "status",
    header: "Status",
    sortable: true,
    style: { width: "165px" },
    body: (r) => <Badge text={r.statusText} className={AR_STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

/* The site's adhoc issue requests of a month, in place of the form. */
const ArListView = ({ onOpen }) => (
  <PurchaseMonthList
    fetchMonth={getAdhocReqMonth}
    columns={COLUMNS}
    dataKey="id"
    noun="request(s)"
    emptyMessage="No adhoc issue requests in this month."
    onOpen={(r) => onOpen(r.id)}
    viewOnly={(r) => r.status !== "N"}
  />
);

export default ArListView;
