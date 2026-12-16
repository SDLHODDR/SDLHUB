import Badge from "../../../../../shared/components/Badge";
import { showDate } from "../../attendance/attendanceUtils";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { WI_STATUS_BADGE } from "./woIssueUtils";

const date = (field, header) => ({
  field,
  header,
  sortable: true,
  className: "text-nowrap",
  style: { width: "115px" },
  body: (r) => showDate(r[field]) || "-",
});

const columns = (isReturn) =>
  [
    {
      field: "issueNo",
      header: isReturn ? "Return No" : "Issue No",
      sortable: true,
      className: "fw-semibold",
      style: { width: "120px" },
    },
    date("date", isReturn ? "Return Date" : "Issue Date"),
    { field: "workOrder", header: "Work Order", sortable: true, style: { width: "120px" } },
    { field: "item", header: "Item", sortable: true },
    !isReturn && { field: "operation", header: "Operation", className: "text-center", style: { width: "90px" } },
    { field: "remarks", header: "Remarks" },
    !isReturn && date("confDate", "Confirm Date"),
    {
      field: "status",
      header: "Status",
      sortable: true,
      style: { width: "165px" },
      body: (r) => <Badge text={r.statusText} className={WI_STATUS_BADGE[r.status] || "bg-secondary"} />,
    },
  ].filter(Boolean);

const ISSUE_COLUMNS = columns(false);
const RETURN_COLUMNS = columns(true);

/* The site's work order issues (isReturn: returns) of a month, in place of the form. */
const WoIssueListView = ({ fetchMonth, onOpen, isReturn = false }) => (
  <PurchaseMonthList
    fetchMonth={fetchMonth}
    columns={isReturn ? RETURN_COLUMNS : ISSUE_COLUMNS}
    dataKey="issueNo"
    noun={isReturn ? "return(s)" : "issue(s)"}
    emptyMessage={`No work order ${isReturn ? "issue returns" : "issues"} in this month.`}
    onOpen={(r) => onOpen(r.issueNo)}
    viewOnly={(r) => r.status !== "N"}
  />
);

export default WoIssueListView;
