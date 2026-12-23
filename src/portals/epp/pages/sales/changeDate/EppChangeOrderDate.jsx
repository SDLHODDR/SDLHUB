import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppChangeDate from "./EppChangeDate";

const COLUMNS = [
  { field: "site", header: "Site Code", style: { width: "110px" } },
  { field: "id", header: "Order No", style: { width: "140px" }, className: "fw-semibold" },
  { header: "Order Date", body: (r) => formatDashDate(r.date), style: { width: "120px" } },
  { field: "custCode", header: "Customer Code", style: { width: "130px" } },
  { field: "custName", header: "Customer Name" },
];

/* Sales > Transaction > Change Order Date (old so_change_order_date.php): sale orders not authorized. */
const EppChangeOrderDate = ({ entry }) => (
  <EppChangeDate
    entry={entry}
    kind="order"
    title="Change Order Date"
    dateLabel="Order Date"
    noun="sale order(s)"
    emptyHint="Choose the site and press Get Data to list its sale orders that aren't authorized."
    emptyText="No unauthorized sale orders for this site."
    columns={COLUMNS}
  />
);

export default EppChangeOrderDate;
