import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getSoOptions } from "../../../services/eppSalesOrderService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { SO_STATUS_BADGE } from "./soUtils";

/* The site's sale orders of a month (old list: in place of the form, and below it while one is open). */
const SoListView = ({ onOpen, openKey, openDate, reloadKey, canEdit = true }) => {
  const columns = [
    { field: "soNo", header: "Sale Order", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "120px" } },
    { field: "customer", header: "Customer", sortable: true },
    { field: "cat", header: "Category", style: { width: "130px" } },
    { field: "itemSer", header: "Item Series", style: { width: "100px" } },
    { field: "confirmed", header: "Confirmed", style: { width: "100px" }, className: "text-center" },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={SO_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.soNo)}
      openKey={openKey}
      openDate={openDate}
      reloadKey={reloadKey}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={(month) => getSoOptions("month", { month })}
      columns={columns}
      dataKey="soNo"
      noun="order(s)"
      emptyMessage="No sale orders in this month."
    />
  );
};

export default SoListView;
