import { useEffect, useMemo, useState } from "react";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppRecordsTable from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import { getRetailReturnRows } from "../../../services/eppRetailReturnService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { srBadge } from "../saleReturn/srUtils";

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
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let live = true;
    getRetailReturnRows("all")
      .then((res) => live && setRows(ok(res, "Unable to load the retail sale returns.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, {
          context: "Sale Return (Retail Sales)",
          fallback: "Unable to load the retail sale returns.",
        });
        setRows([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const sorted = useMemo(() => lastChangedFirst((rows || []).map((r) => ({ ...r, code: r.tranId }))), [rows]);
  const invOf = useMemo(() => Object.fromEntries((rows || []).map((r) => [r.tranId, r.invoiceId])), [rows]);

  return (
    <EppRecordsTable
      rows={sorted}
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
      changedWidth="190px"
      loading={rows === null}
      onOpen={(code) => onOpen(invOf[code])}
      view={() => true}
    />
  );
};
