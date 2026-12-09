import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getPoRcpMonth } from "../../../services/eppPoReceiptService";
import PurchaseMonthList from "../PurchaseMonthList";
import { money } from "../po/poUtils";
import { RCP_STATUS_BADGE } from "./rcpUtils";

/* The site's purchase receipts of a month (the old list button, shown in place of the form). */
const RcpListView = ({ onOpen }) => {
  const columns = [
    {
      field: "tranId",
      header: "GRN No",
      sortable: true,
      style: { width: "140px" },
      body: (r) => (
        <button type="button" className="btn btn-link p-0 fw-semibold" onClick={() => onOpen(r.tranId)}>
          {r.tranId}
        </button>
      ),
    },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "poNo", header: "Purchase Order", sortable: true, style: { width: "140px" } },
    { field: "supplier", header: "Supplier", sortable: true },
    { field: "dcNo", header: "Invoice No", style: { width: "130px" } },
    { header: "Amount", body: (r) => money(r.amount), className: "text-end", style: { width: "120px" } },
    { header: "Tax", body: (r) => money(r.taxAmt), className: "text-end", style: { width: "110px" } },
    { header: "Net", body: (r) => money(r.total), className: "text-end fw-semibold", style: { width: "120px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={RCP_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      fetchMonth={getPoRcpMonth}
      columns={columns}
      dataKey="tranId"
      noun="receipt(s)"
      emptyMessage="No purchase receipts in this month."
      minWidth="1000px"
    />
  );
};

export default RcpListView;
