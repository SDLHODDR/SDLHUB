import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getPoOptions } from "../../../services/eppPurchaseOrderService";
import PurchaseMonthList from "../PurchaseMonthList";
import { money, PO_STATUS_BADGE } from "./poUtils";

/* The site's purchase orders of a month (the list: in place of the form, and below it while one is open). */
const PoListView = ({ onOpen, openKey, openDate, reloadKey, canEdit = true }) => {
  const columns = [
    {
      field: "poNo",
      header: "PO No",
      sortable: true,
      style: { width: "150px" },
      className: "fw-semibold",
    },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "120px" } },
    { field: "supplier", header: "Supplier", sortable: true },
    { field: "itemSer", header: "Item Series", style: { width: "110px" } },
    { header: "Amount", body: (r) => money(r.amount), className: "text-end", style: { width: "120px" } },
    { header: "Tax", body: (r) => money(r.taxAmt), className: "text-end", style: { width: "110px" } },
    { header: "Net", body: (r) => money(r.total), className: "text-end fw-semibold", style: { width: "120px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={PO_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.poNo)}
      openKey={openKey}
      openDate={openDate}
      reloadKey={reloadKey}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={(month) => getPoOptions("month", { month })}
      columns={columns}
      dataKey="poNo"
      noun="order(s)"
      emptyMessage="No purchase orders in this month."
    />
  );
};

export default PoListView;
