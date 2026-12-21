import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getDespOptions } from "../../../services/eppSoDespatchService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { money } from "../../purchase/po/poUtils";
import { sdBadge } from "./sdUtils";

/* The site's despatches of a month (old "?list=true": in place of the form). */
const SdListView = ({ onOpen, openKey, openDate, reloadKey, canEdit = true }) => {
  const columns = [
    { field: "despId", header: "Despatch No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "120px" } },
    { field: "customer", header: "Customer", sortable: true },
    { field: "soNo", header: "Sale Order", sortable: true, style: { width: "130px" } },
    {
      header: "Value",
      body: (r) => money(r.value),
      style: { width: "120px" },
      className: "text-end",
      alignHeader: "right",
    },
    { field: "confirmed", header: "Confirmed", style: { width: "100px" }, className: "text-center" },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={sdBadge(r.status, r.statusText)} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.despId)}
      openKey={openKey}
      openDate={openDate}
      reloadKey={reloadKey}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={(month) => getDespOptions("month", { month })}
      columns={columns}
      dataKey="despId"
      noun="despatch(es)"
      emptyMessage="No despatches in this month."
    />
  );
};

export default SdListView;
