import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getSoOptions } from "../../../services/eppSalesOrderService";
import { SO_STATUS_BADGE } from "./soUtils";
import EppYearTable from "../../../components/common/EppYearTable";

const COLUMNS = [
  { field: "code", header: "Sale Order", sortable: true, style: { width: "130px" }, className: "fw-semibold" },
  {
    field: "date",
    header: "Date",
    sortable: true,
    body: (r) => formatDashDate(r.date),
    style: { width: "115px" },
  },
  { field: "customer", header: "Customer", sortable: true },
  { field: "cat", header: "Category", sortable: true, style: { width: "120px" } },
  { field: "itemSer", header: "Series", sortable: true, style: { width: "80px" } },
  { field: "confirmed", header: "Confirmed", sortable: true, style: { width: "100px" }, className: "text-center" },
  {
    field: "statusText",
    header: "Status",
    sortable: true,
    body: (r) => <Badge text={r.statusText} className={SO_STATUS_BADGE[r.status] || "bg-secondary"} />,
    style: { width: "160px" },
  },
];

/* Table view: every sale order of the company in the EPP year, a month at a time, last changed first. */
const SoTableView = ({ onOpen, canEdit = true }) => {
  return (
    <EppYearTable
      load={() => getSoOptions("all")}
      codeOf={(r) => r.soNo}
      columns={COLUMNS}
      onOpen={onOpen}
      view={(r) => !canEdit || r.status !== "N"}
      context="Sales Order"
      what="the sale orders"
      monthBy="date"
      noun="sale order(s)"
    />
  );
};

export default SoTableView;
