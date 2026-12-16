import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getConsReturnMonth } from "../../../services/eppConsReturnService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { ADI_STATUS_BADGE, amt2, qty3 } from "../adjIssue/adjIssueUtils";

const num = (field, header, format) => ({
  field,
  header,
  body: (r) => format(r[field]),
  style: { width: "110px" },
  className: "text-end",
  alignHeader: "right",
});

/* The site's consumption returns of a month (the list, in place of the form). */
const CrtListView = ({ onOpen, canEdit = true }) => {
  const columns = [
    { field: "tranId", header: "Return No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
    {
      field: "date",
      header: "Date",
      sortable: true,
      body: (r) => formatDashDate(r.date),
      style: { width: "115px" },
      className: "text-nowrap",
    },
    { field: "consOrder", header: "Order No", sortable: true, style: { width: "130px" } },
    { field: "item", header: "Item", sortable: true },
    { field: "remarks", header: "Remarks" },
    { field: "madeBy", header: "Made By", style: { width: "170px" } },
    { field: "lines", header: "Lots", className: "text-center", style: { width: "70px" } },
    num("quantity", "Quantity", qty3),
    num("amount", "Value", amt2),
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
      fetchMonth={getConsReturnMonth}
      columns={columns}
      dataKey="tranId"
      noun="return(s)"
      emptyMessage="No consumption returns in this month."
    />
  );
};

export default CrtListView;
