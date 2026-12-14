import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getAllocOrderMonth } from "../../../services/eppAllocOrderService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { ALO_STATUS_BADGE, qty2 } from "./allocOrderUtils";

/* The site's allocation orders of a month (the list, in place of the form). */
const AloListView = ({ onOpen, canEdit = true }) => {
  const num = (field, header, width = "100px") => ({
    field,
    header,
    body: (r) => qty2(r[field]),
    style: { width },
    className: "text-end",
    alignHeader: "right",
  });
  const columns = [
    { field: "id", header: "Order No", sortable: true, style: { width: "110px" }, className: "fw-semibold" },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "itemSer", header: "Item Series", style: { width: "100px" } },
    { field: "customer", header: "Customer", style: { width: "180px" } },
    { field: "remarks", header: "Remark" },
    { field: "madeBy", header: "Made By", style: { width: "160px" } },
    { field: "lines", header: "Lines", className: "text-center", style: { width: "70px" } },
    num("ordered", "Ordered"),
    num("issued", "Issued"),
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={ALO_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "140px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.id)}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={getAllocOrderMonth}
      columns={columns}
      dataKey="id"
      noun="order(s)"
      emptyMessage="No allocation orders in this month."
    />
  );
};

export default AloListView;
