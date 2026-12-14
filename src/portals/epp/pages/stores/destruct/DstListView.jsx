import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getDestructMonth } from "../../../services/eppDestructService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { ADI_STATUS_BADGE, amt2 } from "../adjIssue/adjIssueUtils";

/* The site's stock destructions of a month (the list, in place of the form). */
const DstListView = ({ onOpen, canEdit = true }) => {
  const columns = [
    { field: "tranId", header: "Destruction No", sortable: true, style: { width: "150px" }, className: "fw-semibold" },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "itemSer", header: "Item Series", sortable: true },
    { field: "remarks", header: "Remark" },
    { field: "madeBy", header: "Made By", style: { width: "170px" } },
    { field: "lines", header: "Lines", className: "text-center", style: { width: "70px" } },
    {
      field: "amount",
      header: "Value",
      body: (r) => amt2(r.amount),
      style: { width: "120px" },
      className: "text-end",
      alignHeader: "right",
    },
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
      fetchMonth={getDestructMonth}
      columns={columns}
      dataKey="tranId"
      noun="destruction(s)"
      emptyMessage="No stock destructions in this month."
    />
  );
};

export default DstListView;
