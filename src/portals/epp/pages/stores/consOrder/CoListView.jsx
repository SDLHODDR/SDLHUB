import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getConsOrderMonth } from "../../../services/eppConsOrderService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { CO_STATUS_BADGE } from "./consOrderUtils";

/* The site's consumption orders of a month (the list: in place of the form, and below it while one is open). */
const CoListView = ({ onOpen, openKey, openDate, reloadKey, canEdit = true }) => {
  const columns = [
    { field: "consOrder", header: "Order No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
    {
      field: "date",
      header: "Order Date",
      sortable: true,
      body: (r) => formatDashDate(r.date),
      style: { width: "115px" },
    },
    { field: "itemSer", header: "Item Series", sortable: true },
    { field: "remarks", header: "Remark" },
    { field: "orderedBy", header: "Ordered By", style: { width: "170px" } },
    { field: "lines", header: "Items", className: "text-center", style: { width: "70px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={CO_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.consOrder)}
      openKey={openKey}
      openDate={openDate}
      reloadKey={reloadKey}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={getConsOrderMonth}
      columns={columns}
      dataKey="consOrder"
      noun="order(s)"
      emptyMessage="No consumption orders in this month."
    />
  );
};

export default CoListView;
