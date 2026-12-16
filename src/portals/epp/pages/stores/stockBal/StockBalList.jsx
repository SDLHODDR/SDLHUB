import { useEffect, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { formatDashDate, isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { getStockBalStock } from "../../../services/eppStockBalService";
import { ok } from "../../outward/outwardUtils";
import { amt2, qty3 } from "../adjIssue/adjIssueUtils";

const num = (field, header, format, width = "115px") => ({
  field,
  header,
  sortable: true,
  body: (r) => format(r[field]),
  style: { width },
  className: "text-end",
  alignHeader: "right",
});
const day = (field, header) => ({
  field,
  header,
  sortable: true,
  body: (r) => formatDashDate(r[field]),
  style: { width: "115px" },
  className: "text-nowrap",
});

/*
 * The site's present stock of an item series on a date, by lot and bin (the table in place of the form). Edit opens
 * the form on that lot, to add stock to it. itemSer / date are kept by the page, so they stay when toggling.
 */
const StockBalList = ({ itemSers, itemSer, date, onFilter, onEdit }) => {
  const [stock, setStock] = useState({ key: "", rows: [] }); // rows of "itemSer|date"
  const [search, setSearch] = useState("");
  const key = itemSer && date ? `${itemSer}|${date}` : "";

  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const [ser, on] = key.split("|");
    getStockBalStock(ser, on)
      .then((res) => live && setStock({ key, rows: ok(res, "Unable to load the stock.") }))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Stock Balance", fallback: "Unable to load the stock." });
        setStock({ key, rows: [] });
      });
    return () => {
      live = false;
    };
  }, [key]);

  const loading = Boolean(key) && stock.key !== key;
  const query = search.trim().toLowerCase();
  const all = stock.key === key ? stock.rows : [];
  const rows = query
    ? all.filter((r) => [r.itemCode, r.descr, r.loc, r.lot, r.bin].some((v) => v.toLowerCase().includes(query)))
    : all;
  const value = rows.reduce((s, r) => s + r.value, 0);

  const columns = [
    { field: "itemCode", header: "Item Code", sortable: true, style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Description", sortable: true, style: { minWidth: "220px" } },
    { field: "loc", header: "Location", sortable: true, style: { width: "100px" } },
    { field: "lot", header: "Lot No", sortable: true, style: { width: "130px" } },
    { field: "bin", header: "Bin No", sortable: true, style: { width: "100px" } },
    num("balance", "Balance", qty3),
    num("allocated", "Allocated", qty3),
    { field: "unit", header: "Unit", style: { width: "70px" } },
    { ...num("rate", "Rate", amt2, "95px"), sortable: false },
    num("value", "Value", amt2),
    day("mfgDate", "Mfg Date"),
    day("expDate", "Exp Date"),
    day("asOn", "Last Changed"),
    {
      key: "action",
      header: "Action",
      style: { width: "80px" },
      body: (r) => <EditButton ariaLabel={`Add stock to lot ${r.lot}`} onClick={() => onEdit(r)} />,
    },
  ];

  return (
    <>
      <div className="d-flex align-items-center gap-2 mb-3">
        <div style={{ width: 280 }}>
          <SDLReactSelect
            value={itemSer}
            options={itemSers}
            onChange={(next) => next && onFilter({ itemSer: next })}
            placeholder="Item Series"
            isClearable={false}
          />
        </div>
        <div style={{ width: 190 }}>
          <SDLCalendar
            value={isoToDate(date)}
            onChange={(next) => next && onFilter({ date: toISODate(next) })}
            allowAllDates
            showHolidays={false}
          />
        </div>
        <SDLSearch value={search} onChange={setSearch} placeholder="Search item, lot, bin..." className="mb-0" />
        {!loading && key && (
          <span className="ms-auto small text-muted text-nowrap">
            {rows.length} lot(s) · Value <b>{amt2(value)}</b>
          </span>
        )}
      </div>
      <SDLDataTable
        data={rows}
        columns={columns}
        loading={loading}
        dataKey="key"
        tableStyle={{ minWidth: "1500px" }}
        emptyMessage={
          !itemSer ? "Select the item series." : query ? "No lots match." : "No stock of this item series on this date."
        }
      />
    </>
  );
};

export default StockBalList;
