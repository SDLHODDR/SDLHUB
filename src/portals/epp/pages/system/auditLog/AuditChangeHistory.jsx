import { useEffect, useMemo, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { getAuditChanges } from "../../../services/eppAuditLogService";

const PAGE_SIZES = [10, 25, 50, 100];
const OPERATIONS = [
  { value: "U", label: "Update", className: "bg-warning" },
  { value: "I", label: "Insert", className: "bg-success" },
  { value: "D", label: "Delete", className: "bg-danger" },
];
const operationOf = (code) => OPERATIONS.find((o) => o.value === code) || { label: code, className: "bg-secondary" };

/** A logged value: "(empty)" when blank. */
const Value = ({ text }) =>
  text === "" ? <span className="text-muted">(empty)</span> : <span className="epp-audit-val">{text}</span>;

/*
 * Audit Log: the open table's logged changes, latest first: when, who, insert / update /
 * delete, which column and row, the old and new value. Filters: column, operation and a
 * date range (sent to the server, which returns at most 1000), plus a search over the rows.
 * `audited` [{column, description}] fills the column filter; `version` reloads.
 */
const AuditChangeHistory = ({ table, audited, version = 0 }) => {
  const [filters, setFilters] = useState({ column: "", operation: "", from: "", to: "" });
  const [search, setSearch] = useState("");
  const [paging, setPaging] = useState({ first: 0, rows: 25 });
  const [result, setResult] = useState({ key: null, data: null });

  const requestKey = JSON.stringify({ table, version, ...filters });
  useEffect(() => {
    let active = true;
    getAuditChanges({ table, ...filters })
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the changes.");
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load audit changes", fallback: "Unable to load the changes." });
        setResult({ key: requestKey, data: { rows: [], limited: false } });
      });
    return () => {
      active = false;
    };
  }, [table, filters, requestKey]);

  const loading = result.key !== requestKey;
  const rows = useMemo(() => (loading ? [] : result.data?.rows || []), [loading, result]);
  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((r) =>
      [r.column, r.columnDesc, r.rowKey, r.oldValue, r.newValue, r.by, r.byName].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }, [rows, search]);

  const columnOptions = useMemo(
    () => audited.map((a) => ({ value: a.column, label: a.description ? `${a.description} (${a.column})` : a.column })),
    [audited],
  );

  const setFilter = (name, value) => {
    setFilters((prev) => ({ ...prev, [name]: value }));
    setPaging((prev) => ({ ...prev, first: 0 }));
  };

  const columns = [
    { header: "Changed On", field: "on", style: { width: "165px", whiteSpace: "nowrap" } },
    {
      header: "Changed By",
      field: "byName",
      body: (row) => (
        <>
          {row.byName || row.by || "-"}
          {row.by && row.byName && row.byName !== row.by && <div className="text-muted small">{row.by}</div>}
        </>
      ),
      style: { minWidth: "150px" },
    },
    {
      header: "Operation",
      field: "operation",
      body: (row) => {
        const op = operationOf(row.operation);
        return <Badge text={op.label} className={op.className} />;
      },
      style: { width: "100px" },
    },
    {
      header: "Column",
      field: "column",
      body: (row) =>
        row.column ? (
          <>
            {row.columnDesc || row.column}
            {row.columnDesc && <div className="text-muted small">{row.column}</div>}
          </>
        ) : (
          <span className="text-muted">Whole row</span>
        ),
      style: { minWidth: "150px" },
    },
    { header: "Row", field: "rowKey", body: (row) => <span className="epp-audit-key">{row.rowKey}</span> },
    {
      header: "Old Value",
      field: "oldValue",
      body: (row) => (row.operation === "U" ? <Value text={row.oldValue} /> : "-"),
    },
    {
      header: "New Value",
      field: "newValue",
      body: (row) => (row.operation === "U" ? <Value text={row.newValue} /> : "-"),
    },
  ];

  return (
    <div className="epp-audit-list epp-audit-history">
      <div className="epp-audit-list-head">
        <h6>
          Change History
          {!loading && <span className="epp-mst-count">{visibleRows.length}</span>}
        </h6>
        <SDLSearch
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPaging((prev) => ({ ...prev, first: 0 }));
          }}
          placeholder="Search changes..."
          className="mb-0"
        />
      </div>

      <div className="row g-2 mb-3">
        <div className="col-lg-3 col-md-6">
          <label className="form-label epp-audit-filter-label">Column</label>
          <SDLReactSelect
            value={filters.column}
            options={columnOptions}
            onChange={(next) => setFilter("column", next || "")}
            placeholder="All columns"
          />
        </div>
        <div className="col-lg-3 col-md-6">
          <label className="form-label epp-audit-filter-label">Operation</label>
          <SDLReactSelect
            value={filters.operation}
            options={OPERATIONS}
            onChange={(next) => setFilter("operation", next || "")}
            placeholder="All operations"
          />
        </div>
        <div className="col-lg-3 col-md-6">
          <label className="form-label epp-audit-filter-label">From Date</label>
          <SDLCalendar
            value={isoToDate(filters.from)}
            onChange={(date) => setFilter("from", date ? toISODate(date) : "")}
            maxDate={isoToDate(filters.to) || undefined}
            allowAllDates
            showHolidays={false}
          />
        </div>
        <div className="col-lg-3 col-md-6">
          <label className="form-label epp-audit-filter-label">To Date</label>
          <SDLCalendar
            value={isoToDate(filters.to)}
            onChange={(date) => setFilter("to", date ? toISODate(date) : "")}
            minDate={isoToDate(filters.from) || undefined}
            allowAllDates
            showHolidays={false}
          />
        </div>
      </div>

      {!loading && result.data?.limited && (
        <p className="epp-audit-hint">Showing the latest 1000 changes. Narrow the filters to see older ones.</p>
      )}

      <SDLDataTable
        data={visibleRows}
        columns={columns}
        loading={loading}
        rows={paging.rows}
        first={paging.first}
        onPage={(event) => setPaging({ first: event.first, rows: event.rows })}
        rowsPerPageOptions={PAGE_SIZES}
        paginator={visibleRows.length > PAGE_SIZES[0]}
        tableStyle={{ minWidth: "1000px" }}
        emptyMessage={rows.length ? "No change matches the search." : "No changes logged for these filters."}
      />
    </div>
  );
};

export default AuditChangeHistory;
