import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getRetailReturnRows } from "../../../services/eppRetailReturnService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { money } from "../../purchase/po/poUtils";
import { srBadge } from "../saleReturn/srUtils";
import EppYearTable from "../../../components/common/EppYearTable";

const status = (r) => <Badge text={r.statusText} className={srBadge(r.status)} />;
const net = (r) => money(r.net);

/* The site's retail returns of a month; opening one shows its invoice. */
export const RrListView = ({ onOpen }) => (
  <PurchaseMonthList
    onOpen={(r) => onOpen(r.invoiceId)}
    viewOnly={() => true}
    fetchMonth={(month) => getRetailReturnRows("month", { month })}
    columns={[
      { field: "tranId", header: "Return No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
      { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "120px" } },
      { field: "invoiceId", header: "Invoice", sortable: true, style: { width: "140px" } },
      { field: "customer", header: "Customer", sortable: true },
      { header: "Net Amount", body: net, style: { width: "120px" }, className: "text-end", alignHeader: "right" },
      { header: "Status", body: status, style: { width: "150px" } },
    ]}
    dataKey="tranId"
    noun="return(s)"
    emptyMessage="No retail sale returns in this month."
  />
);

/* Table view: every retail return of the company in the EPP year, last changed first. */
export const RrTableView = ({ onOpen }) => {
  return (
    <EppYearTable
      load={() => getRetailReturnRows("all")}
      codeOf={(r) => r.tranId}
      columns={[
        { field: "code", header: "Return No", sortable: true, style: { width: "130px" }, className: "fw-semibold" },
        {
          field: "date",
          header: "Date",
          sortable: true,
          body: (r) => formatDashDate(r.date),
          style: { width: "115px" },
        },
        { field: "invoiceId", header: "Invoice", sortable: true, style: { width: "130px" } },
        { field: "customer", header: "Customer", sortable: true },
        {
          field: "net",
          header: "Net Amount",
          sortable: true,
          body: net,
          style: { width: "115px" },
          className: "text-end",
          alignHeader: "right",
        },
        { field: "statusText", header: "Status", sortable: true, body: status, style: { width: "140px" } },
      ]}
      onOpen={(_code, r) => onOpen(r.invoiceId)}
      view={() => true}
      context="Sale Return (Retail Sales)"
      what="the retail sale returns"
    />
  );
};
