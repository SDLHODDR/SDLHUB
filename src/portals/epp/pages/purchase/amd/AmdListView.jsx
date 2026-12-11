import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getPoAmdMonth } from "../../../services/eppPoAmendmentService";
import PurchaseMonthList from "../PurchaseMonthList";
import { AMD_STATUS_BADGE } from "./amdUtils";

/* The site's PO amendments of a month (the list: in place of the form, and below it while one is open). */
const AmdListView = ({ onOpen, openKey, openDate, reloadKey, canEdit = true }) => {
  const columns = [
    {
      field: "amdNo",
      header: "Amendment No",
      sortable: true,
      style: { width: "150px" },
      className: "fw-semibold",
    },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "120px" } },
    { field: "poNo", header: "Purchase Order", sortable: true, style: { width: "150px" } },
    { field: "supplier", header: "Supplier", sortable: true },
    { field: "remarks", header: "Remarks" },
    { field: "lines", header: "Items", className: "text-center", style: { width: "80px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={AMD_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.amdNo)}
      openKey={openKey}
      openDate={openDate}
      reloadKey={reloadKey}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={getPoAmdMonth}
      columns={columns}
      dataKey="amdNo"
      noun="amendment(s)"
      emptyMessage="No PO amendments in this month."
    />
  );
};

export default AmdListView;
