import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { showDate } from "../../attendance/attendanceUtils";

const right = { className: "text-end", alignHeader: "right" };

/*
 * The packing BOMs of a contract, each with its materials (pack quantity x BOM quantity): stock, quantity in progress and
 * when it is expected. Rows without enough stock are pink (`marked`). onDelete(pack): the bin on the BOM's heading row.
 */
const WcPacking = ({ packs, marked = true, onDelete, disabled = false }) => {
  const rows = packs.flatMap((p) =>
    p.lines.length
      ? p.lines.map((l) => ({ ...l, packId: p.id }))
      : [{ key: `${p.id}|none`, packId: p.id, empty: true }],
  );
  const byId = Object.fromEntries(packs.map((p) => [p.id, p]));
  const num = (field) => (r) => (r.empty ? "" : (r[field] ?? "-"));
  const columns = [
    {
      field: "itemCode",
      header: "Item Code",
      style: { width: "130px" },
      body: (r) => (r.empty ? <span className="text-muted">No materials</span> : r.itemCode),
    },
    { field: "descr", header: "Description" },
    { field: "unit", header: "Unit", className: "text-center", style: { width: "70px" } },
    { field: "bomQty", header: "BOM Qty", ...right, style: { width: "100px" }, body: num("bomQty") },
    { field: "required", header: "Required Qty", ...right, style: { width: "115px" }, body: num("required") },
    { field: "stock", header: "Stock", ...right, style: { width: "115px" }, body: num("stock") },
    { field: "inProgress", header: "Inprogress Qty", ...right, style: { width: "125px" }, body: num("inProgress") },
    {
      field: "expectedOn",
      header: "Expected on",
      className: "text-center text-nowrap",
      style: { width: "120px" },
      body: (r) => (r.empty ? "" : showDate(r.expectedOn) || "-"),
    },
  ];

  return (
    <SDLDataTable
      className="epp-wo-materials"
      data={rows}
      columns={columns}
      dataKey="key"
      paginator={false}
      stripedRows={false}
      rowGroupMode="subheader"
      groupRowsBy="packId"
      rowGroupHeaderTemplate={(r) => {
        const p = byId[r.packId];
        return (
          <div className="epp-wc-pack-head">
            <span>
              BOM <b>{p.bomCode}</b>
            </span>
            <span>
              Item <b>{p.itemName}</b>
            </span>
            <span>
              Pack Qty <b>{p.quantity}</b> {p.unit}
            </span>
            <span>
              Process Qty Used <b>{p.used}</b>
            </span>
            {onDelete && (
              <span className="ms-auto">
                <DeleteButton ariaLabel="Delete packing BOM" onClick={() => onDelete(p)} disabled={disabled} />
              </span>
            )}
          </div>
        );
      }}
      rowClassName={(r) => (marked && r.short ? "epp-wo-short" : "")}
      tableStyle={{ minWidth: "950px" }}
      emptyMessage="No packing BOMs added."
    />
  );
};

export default WcPacking;
