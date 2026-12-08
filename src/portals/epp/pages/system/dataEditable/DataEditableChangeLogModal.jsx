import { useEffect, useRef, useState } from "react";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import { handleError } from "../../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { toISODate } from "../../../../../shared/utils/formatUtils";
import { getDataEditableChangeLog } from "../../../services/eppDataEditableService";
import EppModal from "../../../components/common/EppModal";
import { DateField, SelectField } from "../../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";

const ALL = "all";
const weekday = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short" });
const Empty = ({ text }) => <span className="epp-de-null">{text}</span>;

/*
 * Change Log of the Editable screen: the changes of all tables (BCS_INLINE_LOG) for a date
 * range, by user and table. "Summary by date" gives each day's changes, records, tables and
 * users (click a day for its changes); "All changes" lists them, latest first. Opens on
 * today's changes by the logged-in user. Filters reload at once; errors show under the field.
 */
const DataEditableChangeLogModal = ({ onClose }) => {
  const today = toISODate(new Date());
  const [filters, setFilters] = useState({ from: today, to: today, by: "me", logTable: ALL }); // the form
  const [query, setQuery] = useState(filters); // the last valid filters, loaded
  const [errors, setErrors] = useState({});
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("summary");
  const [search, setSearch] = useState("");
  const [paging, setPaging] = useState({ first: 0, rows: 10 });
  const bodyRef = useRef(null);

  useEffect(() => {
    let active = true;
    getDataEditableChangeLog({
      from: query.from,
      to: query.to,
      by: query.by === ALL ? "" : query.by,
      logTable: query.logTable === ALL ? "" : query.logTable,
    })
      .then((res) => {
        if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to load the change log."), { data: res });
        if (active) setData(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        const fe = fieldErrors(error);
        if (Object.keys(fe).length) {
          setErrors(fe);
          focusFirstInvalid(bodyRef.current);
        } else handleError(error, { context: "Change log", fallback: "Unable to load the change log." });
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [query]);

  // A filter changed: check it here, load only when valid.
  const setFilter = (patch) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    setPaging((p) => ({ ...p, first: 0 }));
    const e = {};
    if (!next.from) e.from = "Please select the from date.";
    if (!next.to) e.to = "Please select the to date.";
    if (next.from && next.to && next.to < next.from) e.to = "The to date can't be before the from date.";
    setErrors(e);
    if (Object.keys(e).length) {
      setTimeout(() => focusFirstInvalid(bodyRef.current));
      return;
    }
    setLoading(true);
    setQuery(next);
  };

  // Filter options
  const me = data?.me || "";
  const userName = Object.fromEntries((data?.users || []).map((u) => [u.value, u.label]));
  const byOptions = [
    { value: ALL, label: "All users" },
    { value: "me", label: me ? `Me (${userName[me] || me})` : "Me" },
    ...(data?.users || []).filter((u) => u.value !== me),
  ];
  const tables = data?.tables || [];
  const tableOptions = [
    { value: ALL, label: "All tables" },
    ...[...new Set([...tables, ...(filters.logTable !== ALL ? [filters.logTable] : [])])].map((t) => ({ value: t, label: t })),
  ];

  // Summary
  const summary = data?.summary || [];
  const totals = summary.reduce(
    (acc, d) => ({ changes: acc.changes + d.changes, records: acc.records + d.records }),
    { changes: 0, records: 0 },
  );
  const names = (list) =>
    list
      .split(", ")
      .filter(Boolean)
      .map((c) => (userName[c] || c).replace(/ \((\w+)\)$/, ""))
      .join(", ");

  const openDay = (date) => {
    setTab("details");
    setSearch("");
    setFilter({ from: date, to: date });
  };

  const SUMMARY_COLUMNS = [
    {
      field: "date",
      header: "Date",
      sortable: true,
      style: { whiteSpace: "nowrap" },
      body: (d) => (
        <span className="epp-de-day">
          {showDate(d.date)}
          <span className="text-muted ms-2">{weekday(d.date)}</span>
        </span>
      ),
    },
    { field: "changes", header: "Changes", sortable: true, className: "text-end", headerClassName: "epp-de-num-head" },
    {
      field: "records",
      header: "Records",
      sortable: true,
      className: "text-end",
      headerClassName: "epp-de-num-head",
      body: (d) => d.records || <Empty text="—" />,
    },
    { field: "tableList", header: "Tables (changes)", className: "epp-de-log-key" },
    { field: "userList", header: "Changed By", body: (d) => names(d.userList) },
  ];

  const DETAIL_COLUMNS = [
    { field: "on", header: "Changed On", sortable: true, style: { whiteSpace: "nowrap" } },
    {
      field: "byName",
      header: "Changed By",
      sortable: true,
      body: (r) => (
        <span className="text-nowrap">
          {r.byName || r.by}
          {r.byName && r.byName !== r.by && <span className="text-muted ms-1">({r.by})</span>}
        </span>
      ),
    },
    { field: "table", header: "Table", sortable: true, className: "fw-semibold" },
    {
      field: "rowKey",
      header: "Record",
      sortable: true,
      className: "epp-de-log-key",
      body: (r) => r.rowKey || <Empty text="not recorded (old page)" />,
    },
    { field: "column", header: "Column", sortable: true },
    { field: "oldValue", header: "Old Value", className: "epp-de-log-old", body: (r) => (r.oldValue === "" ? <Empty text="empty" /> : r.oldValue) },
    { field: "newValue", header: "New Value", className: "epp-de-log-new", body: (r) => (r.newValue === "" ? <Empty text="empty" /> : r.newValue) },
  ];

  const q = search.trim().toLowerCase();
  const rows = (data?.rows || []).filter(
    (r) => !q || [r.table, r.column, r.rowKey, r.oldValue, r.newValue, r.by, r.byName, r.on].some((v) => String(v).toLowerCase().includes(q)),
  );

  const range = query.from === query.to ? showDate(query.from) : `${showDate(query.from)} to ${showDate(query.to)}`;

  return (
    <EppModal
      title="Change Log"
      subtitle="All tables changed from the Editable screen"
      size="xl"
      onClose={onClose}
      footer={<CancelButton onClick={onClose}>Close</CancelButton>}
    >
      <div ref={bodyRef}>
        <div className="row g-3 mb-3">
          <div className="col-md-3">
            <DateField label="From Date" required value={filters.from} maxDate={today} onChange={(v) => setFilter({ from: v })} error={errors.from} />
          </div>
          <div className="col-md-3">
            <DateField label="To Date" required value={filters.to} maxDate={today} onChange={(v) => setFilter({ to: v })} error={errors.to} />
          </div>
          <div className="col-md-3">
            <SelectField label="Changed By" value={filters.by} options={byOptions} onChange={(v) => setFilter({ by: v || ALL })} error={errors.by} />
          </div>
          <div className="col-md-3">
            <SelectField
              label="Table"
              value={filters.logTable}
              options={tableOptions}
              onChange={(v) => setFilter({ logTable: v || ALL })}
              error={errors.logTable}
            />
          </div>
        </div>

        <div className="epp-de-log-tools">
          <ul className="nav nav-tabs epp-de-tabs">
            <li className="nav-item">
              <button type="button" className={`nav-link${tab === "summary" ? " active" : ""}`} onClick={() => setTab("summary")}>
                Summary by Date
              </button>
            </li>
            <li className="nav-item">
              <button type="button" className={`nav-link${tab === "details" ? " active" : ""}`} onClick={() => setTab("details")}>
                All Changes
              </button>
            </li>
          </ul>
          {tab === "details" && (
            <SDLSearch
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPaging((p) => ({ ...p, first: 0 }));
              }}
              placeholder="Search the changes..."
              className="mb-0"
            />
          )}
        </div>

        <div className="epp-de-filtered mb-2">
          {loading
            ? "Loading..."
            : data && (
                <>
                  {range}: <b>{totals.changes}</b> change(s) on <b>{totals.records}</b> record(s), {summary.length} day(s)
                  {tab === "details" && data.limited ? " · latest 1000 changes listed" : ""}
                  {tab === "summary" && summary.length > 0 ? " · click a day to see its changes" : ""}
                </>
              )}
        </div>

        {tab === "summary" ? (
          <SDLDataTable
            data={loading ? [] : summary}
            columns={SUMMARY_COLUMNS}
            dataKey="date"
            loading={loading}
            onRowClick={(e) => openDay(e.data.date)}
            removableSort
            tableStyle={{ minWidth: "760px" }}
            emptyMessage="No changes in this period."
          />
        ) : (
          <SDLDataTable
            data={loading ? [] : rows}
            columns={DETAIL_COLUMNS}
            dataKey="id"
            loading={loading}
            first={paging.first}
            rows={paging.rows}
            onPage={(e) => setPaging({ first: e.first, rows: e.rows })}
            removableSort
            tableStyle={{ minWidth: "900px" }}
            emptyMessage={data?.rows?.length ? "No change matches the search." : "No changes in this period."}
          />
        )}
      </div>
    </EppModal>
  );
};

export default DataEditableChangeLogModal;
