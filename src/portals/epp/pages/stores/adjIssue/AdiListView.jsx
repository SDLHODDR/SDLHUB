import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getAdjIssueMonth } from "../../../services/eppAdjIssueService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { ADI_STATUS_BADGE } from "./adjIssueUtils";

/* The site's adjustment issues / receipts (type) of a month (the list, in place of the form). */
const AdiListView = ({ onOpen, canEdit = true, type = "I" }) => {
  const columns = [
    {
      field: "tranId",
      header: type === "R" ? "Receipt No" : "Issue No",
      sortable: true,
      style: { width: "140px" },
      className: "fw-semibold",
    },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "itemSer", header: "Item Series", sortable: true },
    { field: "remarks", header: "Remark" },
    { field: "madeBy", header: "Made By", style: { width: "170px" } },
    { field: "lines", header: "Lines", className: "text-center", style: { width: "70px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={ADI_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.tranId)}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={(month) => getAdjIssueMonth(month, type)}
      columns={columns}
      dataKey="tranId"
      noun="adjustment(s)"
      emptyMessage={`No adjustment ${type === "R" ? "receipts" : "issues"} in this month.`}
    />
  );
};

export default AdiListView;
