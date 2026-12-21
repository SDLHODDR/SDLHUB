import { useEffect, useMemo, useState } from "react";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppRecordsTable from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import { getDespOptions } from "../../../services/eppSoDespatchService";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { sdBadge } from "./sdUtils";

const COLUMNS = [
  { field: "code", header: "Despatch No", sortable: true, style: { width: "130px" }, className: "fw-semibold" },
  { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
  { field: "customer", header: "Customer", sortable: true },
  { field: "soNo", header: "Sale Order", sortable: true, style: { width: "120px" } },
  {
    field: "value",
    header: "Value",
    sortable: true,
    body: (r) => money(r.value),
    style: { width: "115px" },
    className: "text-end",
    alignHeader: "right",
  },
  {
    field: "statusText",
    header: "Status",
    sortable: true,
    body: (r) => <Badge text={r.statusText} className={sdBadge(r.status, r.statusText)} />,
    style: { width: "160px" },
  },
];

/* Table view: every despatch of the company in the EPP year, last changed first. */
const SdTableView = ({ onOpen, canEdit = true }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let live = true;
    getDespOptions("all")
      .then((res) => live && setRows(ok(res, "Unable to load the despatches.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "SO Despatch", fallback: "Unable to load the despatches." });
        setRows([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const sorted = useMemo(() => lastChangedFirst((rows || []).map((r) => ({ ...r, code: r.despId }))), [rows]);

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

export default SdTableView;
