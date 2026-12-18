import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";

const num = (field, header, width = "120px") => ({
  field,
  header,
  className: "text-end",
  alignHeader: "right",
  style: { width },
});

/* RM or PM of the calculation: required, stock, lead time, norms of stock and the quantity to order. */
const MrpMaterials = ({ rows, ser }) => (
  <SDLDataTable
    data={rows.map((r, i) => ({ ...r, no: i + 1 }))}
    columns={[
      { field: "no", header: "No", className: "text-center", style: { width: "60px" } },
      { field: "itemCode", header: "Item Code", sortable: true, style: { width: "130px" } },
      { field: "descr", header: "Description", sortable: true },
      { field: "unit", header: "Unit", className: "text-center", style: { width: "70px" } },
      num("required", ser === "PM" ? "Required Quantity" : "Req Qty"),
      num("stock", "Stock"),
      num("leadTime", "Purchase Lead Time (Days)", "130px"),
      num("normDays", "Norms of Stock (Days)", "130px"),
      num("reqOrder", "Req Order Qty", "130px"),
    ]}
    dataKey="itemCode"
    rows={25}
    emptyMessage={`No ${ser} calculated for this month.`}
  />
);

export default MrpMaterials;
