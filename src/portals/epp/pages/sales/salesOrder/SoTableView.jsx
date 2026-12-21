import { useEffect, useMemo, useState } from "react";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppRecordsTable from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import { getSoOptions } from "../../../services/eppSalesOrderService";
import { ok } from "../../outward/outwardUtils";
import { SO_STATUS_BADGE } from "./soUtils";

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

/* Table view: every sale order of the company in the EPP year, last changed first. */
const SoTableView = ({ onOpen, canEdit = true }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let live = true;
    getSoOptions("all")
      .then((res) => live && setRows(ok(res, "Unable to load the sale orders.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Sales Order", fallback: "Unable to load the sale orders." });
        setRows([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const sorted = useMemo(() => lastChangedFirst((rows || []).map((r) => ({ ...r, code: r.soNo }))), [rows]);

  return (
    <EppRecordsTable
      rows={sorted}
      columns={COLUMNS}
      changedWidth="190px"
      loading={rows === null}
      onOpen={(code) => onOpen(code)}
      view={(r) => !canEdit || r.status !== "N"}
    />
  );
};

export default SoTableView;
