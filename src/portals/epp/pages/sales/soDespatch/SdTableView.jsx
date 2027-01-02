import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getDespOptions } from "../../../services/eppSoDespatchService";
import { money } from "../../purchase/po/poUtils";
import { sdBadge } from "./sdUtils";
import EppYearTable from "../../../components/common/EppYearTable";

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

/* Table view: every despatch of the company in the EPP year, a month at a time, last changed first. */
const SdTableView = ({ onOpen, canEdit = true }) => {
  return (
    <EppYearTable
      load={() => getDespOptions("all")}
      codeOf={(r) => r.despId}
      columns={COLUMNS}
      onOpen={onOpen}
      view={(r) => !canEdit || r.status !== "N"}
      context="SO Despatch"
      what="the despatches"
      monthBy="date"
      noun="despatch(es)"
    />
  );
};

export default SdTableView;
