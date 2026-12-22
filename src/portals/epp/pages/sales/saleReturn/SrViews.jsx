import { useEffect, useMemo, useState } from "react";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppRecordsTable from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import { getSretOptions } from "../../../services/eppSaleReturnService";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { srBadge } from "./srUtils";

const status = (r) => <Badge text={r.statusText} className={srBadge(r.status)} />;
const net = (r) => money(r.net);

/* The site's returns of a month (old "?list=true": in place of the form). */
export const SrListView = ({ onOpen, canEdit = true }) => (
  <PurchaseMonthList
    onOpen={(r) => onOpen(r.tranId)}
    viewOnly={(r) => !canEdit || r.status !== "N"}
    fetchMonth={(month) => getSretOptions("month", { month })}
    columns={[
      { field: "tranId", header: "Return No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
      { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "120px" } },
      { field: "customer", header: "Customer", sortable: true },
      { field: "invoiceId", header: "Invoice", sortable: true, style: { width: "130px" } },
      { header: "Net Amount", body: net, style: { width: "120px" }, className: "text-end", alignHeader: "right" },
      { field: "confirmed", header: "Confirmed", style: { width: "100px" }, className: "text-center" },
      { header: "Status", body: status, style: { width: "170px" } },
    ]}
    dataKey="tranId"
    noun="return(s)"
    emptyMessage="No sale returns in this month."
  />
);

/* Table view: every return of the company in the EPP year, last changed first. */
export const SrTableView = ({ onOpen, canEdit = true }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let live = true;
    getSretOptions("all")
      .then((res) => live && setRows(ok(res, "Unable to load the sale returns.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Sale Return", fallback: "Unable to load the sale returns." });
        setRows([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const sorted = useMemo(() => lastChangedFirst((rows || []).map((r) => ({ ...r, code: r.tranId }))), [rows]);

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
        { field: "customer", header: "Customer", sortable: true },
        { field: "invoiceId", header: "Invoice", sortable: true, style: { width: "120px" } },
        {
          field: "net",
          header: "Net Amount",
          sortable: true,
          body: net,
          style: { width: "115px" },
          className: "text-end",
          alignHeader: "right",
        },
        { field: "statusText", header: "Status", sortable: true, body: status, style: { width: "160px" } },
      ]}
      changedWidth="190px"
      loading={rows === null}
      onOpen={(code) => onOpen(code)}
      view={(r) => !canEdit || r.status !== "N"}
    />
  );
};
