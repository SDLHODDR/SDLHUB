import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getIndentMonth } from "../../../services/eppIndentService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { IND_STATUS_BADGE } from "./indentUtils";

/* The site's indents of a month (the list: in place of the form, and below it while one is open). */
const IndListView = ({ onOpen, openKey, openDate, reloadKey, canEdit = true }) => {
  const columns = [
    { field: "indNo", header: "Indent No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "itemSer", header: "Item Series", sortable: true },
    { field: "remarks", header: "Remark" },
    { field: "requestedBy", header: "Requested By", style: { width: "170px" } },
    { field: "lines", header: "Items", className: "text-center", style: { width: "70px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={IND_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.indNo)}
      openKey={openKey}
      openDate={openDate}
      reloadKey={reloadKey}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={getIndentMonth}
      columns={columns}
      dataKey="indNo"
      noun="indent(s)"
      emptyMessage="No indents in this month."
    />
  );
};

export default IndListView;
