import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getGrnRetOptions } from "../../../services/eppGrnReturnService";
import PurchaseMonthList from "../PurchaseMonthList";
import { money } from "../po/poUtils";
import { RET_STATUS_BADGE } from "../return/retUtils";

/* The site's GRN returns of a month (the old list button, shown in place of the form). */
const GrnRetListView = ({ onOpen }) => {
  const columns = [
    {
      field: "tranId",
      header: "Return No",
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
    { field: "grnNo", header: "Receipt", style: { width: "130px" } },
    { field: "supplier", header: "Supplier", sortable: true },
    { header: "Net", body: (r) => money(r.total), className: "text-end fw-semibold", style: { width: "120px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={RET_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      fetchMonth={(month) => getGrnRetOptions("month", { month })}
      columns={columns}
      dataKey="tranId"
      noun="return(s)"
      emptyMessage="No GRN returns in this month."
    />
  );
};

export default GrnRetListView;
