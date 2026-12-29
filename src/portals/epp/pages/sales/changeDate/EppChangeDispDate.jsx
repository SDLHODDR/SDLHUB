import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppChangeDate from "./EppChangeDate";

const COLUMNS = [
  { field: "site", header: "Site Code", style: { width: "110px" } },
  { field: "id", header: "Desp ID", style: { width: "130px" }, className: "fw-semibold" },
  { header: "Desp Date", body: (r) => formatDashDate(r.date), style: { width: "120px" } },
  { field: "saleOrder", header: "Sales Order", style: { width: "130px" } },
  { field: "custCode", header: "Code", style: { width: "110px" } },
  { field: "custName", header: "Customer Name" },
];

/* Sales > Transaction > Change Dispatch Date (old so_change_disp_date.php): despatches not authorized, without items. */
const EppChangeDispDate = ({ entry }) => (
  <EppChangeDate
    entry={entry}
    kind="desp"
    title="Change Dispatch Date"
    dateLabel="Dispatch Date"
    noun="despatch(es)"
    emptyHint="Choose the site and press Get Data to list its despatches without items that aren't authorized."
    emptyText="No despatches without items for this site."
    columns={COLUMNS}
  />
);

export default EppChangeDispDate;
