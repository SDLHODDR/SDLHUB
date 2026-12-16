import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { showDate } from "../../attendance/attendanceUtils";
import { materialRows } from "./workOrderUtils";

const right = { className: "text-end", alignHeader: "right" };

/*
 * The materials of a work order by operation, each followed by its alternates (in italics): BOM and required quantity,
 * stock, quantity in progress and when it is expected. Rows without enough stock are pink (`marked`).
 * choices + onPick(row): authorizing - a radio per material to use the item or one of its alternates.
 */
const WoMaterials = ({ lines, marked = true, choices = null, onPick, disabled = false }) => {
  const picking = Boolean(choices);
  const text = (field) => (r) => (r.isAlt ? <i>{r[field]}</i> : r[field]);
  const columns = [
    ...(picking
      ? [
          {
            key: "pick",
            header: "",
            className: "text-center",
            style: { width: "44px" },
            body: (r) => (
              <input
                type="radio"
                className="form-check-input"
                name={`wo-line-${r.lineId}`}
                checked={r.picked}
                disabled={disabled}
                onChange={() => onPick(r)}
                aria-label={`Use ${r.itemCode}`}
              />
            ),
          },
        ]
      : []),
    {
      field: "itemCode",
      header: "Item Code",
      style: { width: "130px" },
      body: (r) =>
        r.isAlt ? <i className="epp-wo-alt-code">{r.itemCode}</i> : <span className="fw-semibold">{r.itemCode}</span>,
    },
    {
      field: "descr",
      header: "Description",
      body: (r) =>
        r.isAlt ? (
          <i>
            {r.descr} <span className="text-muted small">(alternate)</span>
          </i>
        ) : (
          r.descr
        ),
    },
    { field: "unit", header: "Unit", className: "text-center", style: { width: "70px" }, body: text("unit") },
    { field: "bomQty", header: "BOM Qty", ...right, style: { width: "100px" }, body: text("bomQty") },
    { field: "required", header: "Required Qty", ...right, style: { width: "115px" }, body: text("required") },
    {
      field: "stock",
      header: "Stock",
      ...right,
      style: { width: "115px" },
      body: (r) => (r.isAlt ? <i>{r.stock ?? "-"}</i> : (r.stock ?? "-")),
    },
    { field: "inProgress", header: "Inprogress Qty", ...right, style: { width: "125px" }, body: text("inProgress") },
    {
      field: "expectedOn",
      header: "Expected on",
      className: "text-center text-nowrap",
      style: { width: "120px" },
      body: (r) => showDate(r.expectedOn) || "-",
    },
  ];

  return (
    <SDLDataTable
      className="epp-wo-materials"
      data={materialRows(lines, choices)}
      columns={columns}
      dataKey="key"
      paginator={false}
      stripedRows={false}
      rowGroupMode="subheader"
      groupRowsBy="operation"
      rowGroupHeaderTemplate={(r) => <b>Operation : {r.operation}</b>}
      // An alternate's shortage only matters when the material itself is short.
      rowClassName={(r) => (marked && r.short && r.lineShort ? "epp-wo-short" : "")}
      tableStyle={{ minWidth: "950px" }}
      emptyMessage="The BOM has no materials from this operation on this date."
    />
  );
};

export default WoMaterials;
