import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getMatGpassMonth } from "../../../services/eppMatGpassService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { MGP_STATUS_BADGE } from "./matGpassUtils";

const COLUMNS = [
  { field: "mpassNo", header: "Gatepass No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
  {
    field: "date",
    header: "Date",
    sortable: true,
    body: (r) => formatDashDate(r.date),
    style: { width: "115px" },
    className: "text-nowrap",
  },
  { field: "supplier", header: "Supplier", sortable: true, style: { minWidth: "220px" } },
  { field: "transName", header: "Transporter", sortable: true },
  { field: "lrNo", header: "LR No", style: { width: "100px" } },
  { field: "lorryNo", header: "Lorry No", style: { width: "100px" } },
  { field: "boxes", header: "Boxes", style: { width: "60px" }, className: "text-center", alignHeader: "center" },
  { field: "lines", header: "Lots", style: { width: "60px" }, className: "text-center", alignHeader: "center" },
  { field: "madeBy", header: "Made By", style: { width: "170px" } },
  {
    header: "Status",
    body: (r) => <Badge text={r.statusText} className={MGP_STATUS_BADGE[r.status] || "bg-secondary"} />,
    style: { width: "170px" },
  },
];

/* The site's gatepasses of a month (the list, in place of the form). */
const MgpListView = ({ onOpen, canEdit = true }) => (
  <PurchaseMonthList
    onOpen={(r) => onOpen(r.mpassNo)}
    viewOnly={(r) => !canEdit || r.status !== "N"}
    fetchMonth={getMatGpassMonth}
    columns={COLUMNS}
    dataKey="mpassNo"
    noun="gatepass(es)"
    emptyMessage="No gatepasses in this month."
  />
);

export default MgpListView;
