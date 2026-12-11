import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getPoRetOptions } from "../../../services/eppPoReturnService";
import PurchaseMonthList from "../PurchaseMonthList";
import { money } from "../po/poUtils";
import { RET_STATUS_BADGE } from "./retUtils";

/* The site's purchase returns of a month (the list: in place of the form, and below it while one is open). */
const RetListView = ({ onOpen, openKey, openDate, reloadKey, canEdit = true }) => {
  const columns = [
    {
      field: "tranId",
      header: "Return No",
      sortable: true,
      style: { width: "140px" },
      className: "fw-semibold",
    },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "poNo", header: "Purchase Order", sortable: true, style: { width: "140px" } },
    { field: "grnNo", header: "Receipt", style: { width: "130px" } },
    {
      field: "supplier",
      header: "Supplier",
      sortable: true,
      body: (r) => (
        <>
          {r.supplier}
          {r.qc && <span className="badge bg-danger ms-2">QC Failed</span>}
        </>
      ),
    },
    { header: "Net", body: (r) => money(r.total), className: "text-end fw-semibold", style: { width: "120px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={RET_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.tranId)}
      openKey={openKey}
      openDate={openDate}
      reloadKey={reloadKey}
      viewOnly={(r) => !canEdit || r.status !== "N" || r.qc}
      fetchMonth={(month) => getPoRetOptions("month", { month })}
      columns={columns}
      dataKey="tranId"
      noun="return(s)"
      emptyMessage="No purchase returns in this month."
    />
  );
};

export default RetListView;
