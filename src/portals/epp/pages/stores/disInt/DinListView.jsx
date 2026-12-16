import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getDisIntMonth } from "../../../services/eppDisIntService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { ADI_STATUS_BADGE, amt2, qty3 } from "../adjIssue/adjIssueUtils";

const date = (field, header) => ({
  field,
  header,
  sortable: true,
  body: (r) => formatDashDate(r[field]),
  style: { width: "115px" },
  className: "text-nowrap",
});

const num = (field, header, format) => ({
  field,
  header,
  body: (r) => format(r[field]),
  style: { width: "105px" },
  className: "text-end",
  alignHeader: "right",
});

const COLUMNS = [
  { field: "tranId", header: "Tran No", sortable: true, style: { width: "130px" }, className: "fw-semibold" },
  date("date", "Date"),
  { field: "item", header: "Item", sortable: true, style: { minWidth: "240px" } },
  { field: "lots", header: "Lots", style: { width: "60px" }, className: "text-center", alignHeader: "center" },
  num("quantity", "Used Qty", qty3),
  { field: "rcpLot", header: "New Lot", style: { width: "115px" } },
  date("rcpDate", "Receipt Date"),
  num("rcpQty", "Received", qty3),
  num("rcpRate", "New Rate", amt2),
  { field: "madeBy", header: "Made By", style: { width: "160px" } },
  {
    header: "Status",
    body: (r) => <Badge text={r.statusText} className={ADI_STATUS_BADGE[r.status] || "bg-secondary"} />,
    style: { width: "170px" },
  },
];

/* The site's dis-integrations of a month (the list, in place of the form). */
const DinListView = ({ onOpen, canEdit = true }) => (
  <PurchaseMonthList
    onOpen={(r) => onOpen(r.tranId)}
    viewOnly={(r) => !canEdit || r.status !== "N"}
    fetchMonth={getDisIntMonth}
    columns={COLUMNS}
    dataKey="tranId"
    noun="dis-integration(s)"
    emptyMessage="No dis-integrations in this month."
  />
);

export default DinListView;
