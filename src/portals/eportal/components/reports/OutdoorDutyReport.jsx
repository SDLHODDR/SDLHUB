import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { OverlayTrigger, Tooltip } from "react-bootstrap";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import ResetButton from "../../../../shared/components/buttons/ResetButton";
import ExportExcelButton from "../../../../shared/components/buttons/ExportExcelButton";
import Badge from "../../../../shared/components/Badge";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import EportalPageLoader from "../loader/EportalPageLoader";
import OutdoorDutyReportModal from "../../modal/OutdoorDutyReportModal";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import { handleError, apiError } from "../../../../shared/services/errorHandler";
import { toDMYDate, toISODate, isoToDate } from "../../../../shared/utils/formatUtils";
import { getOutdoorDutyReport, exportOutdoorDutyReport } from "../../services/outdoorDutyService";
import "../../assets/css/wideContentPages.css";
import "../../assets/css/outdoorDutyReport.css";

const todayISO = () => toISODate(new Date());
const daysAgoISO = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
};
const defaultFilters = () => ({ from: daysAgoISO(29), to: todayISO(), empCode: "", status: "", outType: "" });

const ALL = (label) => ({ value: "", label });

/* Post meeting remarks filter (done in the page, on the loaded rows). */
const REMARKS_FILTERS = [
  ALL("All"),
  { value: "submitted", label: "Submitted" },
  { value: "due", label: "Not submitted" },
  { value: "unread", label: "Submitted, not read" },
  { value: "read", label: "Read by manager" },
];
const matchesRemarks = (row, filter) => {
  if (!filter) return true;
  if (filter === "unread") return row.postState === "submitted" && row.reviewState !== "read";
  if (filter === "read") return row.reviewState === "read";
  return row.postState === filter;
};

const TABS = [
  { key: "list", label: "Outdoor Duties" },
  { key: "employees", label: "By Employee" },
];

/* Which rows each summary card stands for (the same rules as countRows). Clicking a card lists them. */
const CARD_TESTS = {
  approved: (r) => r.status === "A",
  rejected: (r) => r.status === "R",
  pending: (r) => r.status === "N" || r.status === "T",
  submitted: (r) => r.postState === "submitted",
  due: (r) => r.postState === "due",
  read: (r) => r.reviewState === "read",
};

/* Counts for the summary cards and the By Employee table. */
const countRows = (rows) => {
  const c = { total: rows.length, approved: 0, rejected: 0, pending: 0, cancelled: 0, submitted: 0, due: 0, read: 0 };
  rows.forEach((r) => {
    if (r.status === "A") c.approved += 1;
    else if (r.status === "R") c.rejected += 1;
    else if (r.status === "N" || r.status === "T") c.pending += 1;
    else c.cancelled += 1;
    if (r.postState === "submitted") c.submitted += 1;
    if (r.postState === "due") c.due += 1;
    if (r.reviewState === "read") c.read += 1;
  });
  return c;
};

const Truncated = ({ text, className = "odr-text-cell" }) =>
  text ? (
    <OverlayTrigger placement="top" overlay={<Tooltip className="odr-tooltip">{text}</Tooltip>}>
      <div className={className} tabIndex={0}>
        {text}
      </div>
    </OverlayTrigger>
  ) : (
    <span className="text-muted">-</span>
  );

const RemarksCell = ({ row }) => {
  if (row.postState === "submitted") return <Truncated text={row.postText} />;
  if (row.postState === "due") return <Badge text="Not submitted" className="badge-danger" />;
  if (row.postState === "waiting") return <span className="text-muted small">After the duty</span>;
  return <span className="text-muted">-</span>;
};

const ReadCell = ({ row }) => {
  if (row.reviewState === "read")
    return (
      <span title={row.readOn}>
        <Badge text="Read" className="badge-success" />
      </span>
    );
  if (row.reviewState === "pending") return <Badge text="Not read" className="badge-warning" />;
  return <span className="text-muted">-</span>;
};

/*
 * Reports > Outdoor Duty Report (managers; the report must be in their menu profile).
 * The outdoor duties of the manager's team (direct and indirect reports in HRMS) and of the
 * requests they approved, with the post meeting remarks: a list, counts, and a By Employee view.
 * A row opens the whole outdoor duty with its task history. Admins see everyone.
 */
const OutdoorDutyReport = () => {
  const location = useLocation();
  const portalHome = `/${getPortalFromPath(location.pathname).key}/dashboard`;

  const [filters, setFilters] = useState(defaultFilters);
  const [remarksFilter, setRemarksFilter] = useState("");
  const [cardFilter, setCardFilter] = useState(""); // summary card clicked, "" = all
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("list");
  const [rows, setRows] = useState([]);
  const [options, setOptions] = useState({ employees: [], outTypes: [], statuses: [] });
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [openId, setOpenId] = useState(null);

  /* ---------------- load ---------------- */
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        setLoading(true);
        const res = await getOutdoorDutyReport(filters, { signal: controller.signal });
        if (!res?.status) throw apiError(res, "Unable to load the outdoor duty report.");
        setRows(res.data?.rows || []);
        setOptions({
          employees: res.data?.employees || [],
          outTypes: res.data?.outTypes || [],
          statuses: res.data?.statuses || [],
        });
        setAccessError("");
      } catch (error) {
        if (controller.signal.aborted) return;
        setRows([]);
        if (error?.response?.status === 403) {
          setAccessError(error.response.data?.message || "You do not have access to the Outdoor Duty Report.");
        } else {
          handleError(error, { context: "Load outdoor duty report", fallback: "Unable to load the outdoor duty report." });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [filters]);

  /* ---------------- filters ---------------- */
  const setFilter = (name, value) => setFilters((current) => ({ ...current, [name]: value || "" }));

  const setFromDate = (date) => {
    const from = toISODate(date) || daysAgoISO(29);
    setFilters((current) => ({ ...current, from, to: current.to < from ? from : current.to }));
  };
  const setToDate = (date) => {
    const to = toISODate(date) || todayISO();
    setFilters((current) => ({ ...current, to, from: current.from > to ? to : current.from }));
  };

  const resetFilters = () => {
    setFilters(defaultFilters());
    setRemarksFilter("");
    setCardFilter("");
    setSearch("");
  };
  const initial = defaultFilters();
  const filtersChanged =
    Object.keys(initial).some((key) => filters[key] !== initial[key]) || remarksFilter !== "" || cardFilter !== "" || search !== "";

  const filteredRows = useMemo(() => rows.filter((row) => matchesRemarks(row, remarksFilter)), [rows, remarksFilter]);

  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const cardRows = CARD_TESTS[cardFilter] ? filteredRows.filter(CARD_TESTS[cardFilter]) : filteredRows;
    if (!query) return cardRows;
    return cardRows.filter((row) =>
      [row.empName, row.outTypeText, row.purpose, row.statusText, row.authBy, row.authRemarks, row.postText].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }, [filteredRows, cardFilter, search]);

  const counts = useMemo(() => countRows(filteredRows), [filteredRows]);

  const byEmployee = useMemo(() => {
    const groups = new Map();
    visibleRows.forEach((row) => {
      if (!groups.has(row.empCode)) groups.set(row.empCode, { empCode: row.empCode, empName: row.empName, rows: [] });
      groups.get(row.empCode).rows.push(row);
    });
    return [...groups.values()]
      .map((g) => {
        const c = countRows(g.rows);
        const asked = c.submitted + c.due;
        return { ...g, ...c, rate: asked ? Math.round((c.submitted / asked) * 100) : null, last: g.rows[0]?.date || "" };
      })
      .sort((a, b) => b.total - a.total || a.empName.localeCompare(b.empName));
  }, [visibleRows]);

  /* ---------------- export ---------------- */
  const handleExport = async () => {
    try {
      setExporting(true);
      await exportOutdoorDutyReport(filters);
    } catch (error) {
      handleError(error, { context: "Export outdoor duty report", fallback: "Unable to export the report." });
    } finally {
      setExporting(false);
    }
  };

  /* ---------------- tables ---------------- */
  const listColumns = [
    {
      field: "date",
      header: "Duty Date",
      sortable: true,
      body: (row) => toDMYDate(isoToDate(row.date)),
      style: { width: "9%", whiteSpace: "nowrap" },
    },
    {
      field: "empName",
      header: "Employee",
      sortable: true,
      body: (row) => <div className="odr-text-cell fw-semibold">{row.empName}</div>,
      style: { width: "13%" },
    },
    { field: "outTypeText", header: "Out Type", sortable: true, style: { width: "10%" } },
    { field: "purpose", header: "Purpose", body: (row) => <Truncated text={row.purpose} />, style: { width: "16%" } },
    {
      field: "statusText",
      header: "Status",
      sortable: true,
      body: (row) => <Badge text={row.statusText} className={`badge-${row.statusColor}`} />,
      style: { width: "9%" },
    },
    {
      field: "authBy",
      header: "Approved / Rejected By",
      body: (row) =>
        row.authBy ? (
          <div className="odr-text-cell">
            {row.authBy}
            {row.authOn && <div className="text-muted small">{row.authOn}</div>}
          </div>
        ) : (
          <span className="text-muted">-</span>
        ),
      style: { width: "12%" },
    },
    { header: "Post Meeting Remarks", body: (row) => <RemarksCell row={row} />, style: { width: "20%" } },
    {
      field: "files",
      header: "Files",
      body: (row) =>
        row.files ? (
          <span title={`${row.files} attachment(s)`}>
            <i className="ti ti-paperclip me-1" />
            {row.files}
          </span>
        ) : (
          <span className="text-muted">-</span>
        ),
      style: { width: "6%" },
    },
    { header: "Read", body: (row) => <ReadCell row={row} />, style: { width: "6%" } },
  ];

  const showEmployee = (empCode) => {
    setFilter("empCode", empCode);
    setTab("list");
  };

  const employeeColumns = [
    {
      field: "empName",
      header: "Employee",
      sortable: true,
      body: (row) => <div className="odr-text-cell fw-semibold">{row.empName}</div>,
      style: { width: "22%" },
    },
    { field: "total", header: "Outdoor Duties", sortable: true, className: "text-end", style: { width: "10%" } },
    { field: "approved", header: "Approved", sortable: true, className: "text-end", style: { width: "9%" } },
    { field: "rejected", header: "Rejected", sortable: true, className: "text-end", style: { width: "9%" } },
    { field: "pending", header: "Pending", sortable: true, className: "text-end", style: { width: "8%" } },
    { field: "cancelled", header: "Cancelled", sortable: true, className: "text-end", style: { width: "9%" } },
    { field: "submitted", header: "Remarks Given", sortable: true, className: "text-end", style: { width: "10%" } },
    {
      field: "due",
      header: "Remarks Missing",
      sortable: true,
      className: "text-end",
      body: (row) => (row.due ? <span className="text-danger fw-semibold">{row.due}</span> : 0),
      style: { width: "10%" },
    },
    {
      field: "rate",
      header: "Remarks %",
      sortable: true,
      className: "text-end",
      body: (row) => (row.rate === null ? <span className="text-muted">-</span> : `${row.rate}%`),
      style: { width: "8%" },
    },
    {
      field: "last",
      header: "Last Duty",
      sortable: true,
      body: (row) => toDMYDate(isoToDate(row.last)),
      style: { width: "9%", whiteSpace: "nowrap" },
    },
  ];

  const cards = [
    { key: "total", label: "Outdoor Duties", value: counts.total, icon: "ti-briefcase", tone: "primary" },
    { key: "approved", label: "Approved", value: counts.approved, icon: "ti-circle-check", tone: "success" },
    { key: "rejected", label: "Rejected", value: counts.rejected, icon: "ti-circle-x", tone: "danger" },
    { key: "pending", label: "Pending", value: counts.pending, icon: "ti-clock", tone: "warning" },
    { key: "submitted", label: "Remarks Given", value: counts.submitted, icon: "ti-message-check", tone: "info" },
    { key: "due", label: "Remarks Missing", value: counts.due, icon: "ti-message-off", tone: "danger" },
    { key: "read", label: "Read by Manager", value: counts.read, icon: "ti-eye-check", tone: "success" },
  ];

  const busy = loading || exporting;

  return (
    <div className="odr-page">
      {busy && <EportalPageLoader />}

      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>Outdoor Duty Report</h4>
          </div>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "Outdoor Duty Report" }]} />
      </div>

      {accessError ? (
        <div className="card">
          <div className="card-body">
            <div className="alert alert-warning mb-0">{accessError}</div>
          </div>
        </div>
      ) : (
        <div className="card eportal-wide-card">
          <div className="card-body">
            {/* ---------- filters ---------- */}
            <div className="row g-2 align-items-end mb-3">
              <div className="col-6 col-md-3 col-xl-2">
                <label className="form-label">From Date</label>
                <SDLCalendar name="fromDate" value={isoToDate(filters.from)} onChange={setFromDate} allowAllDates />
              </div>
              <div className="col-6 col-md-3 col-xl-2">
                <label className="form-label">To Date</label>
                <SDLCalendar
                  name="toDate"
                  value={isoToDate(filters.to)}
                  onChange={setToDate}
                  allowAllDates
                  minDate={isoToDate(filters.from)}
                />
              </div>
              <div className="col-12 col-md-6 col-xl-3">
                <label className="form-label">Employee</label>
                <SDLReactSelect
                  value={filters.empCode}
                  options={[ALL("All Employees"), ...options.employees]}
                  onChange={(value) => setFilter("empCode", value)}
                  isClearable={false}
                />
              </div>
              <div className="col-6 col-md-4 col-xl-2">
                <label className="form-label">Out Type</label>
                <SDLReactSelect
                  value={filters.outType}
                  options={[ALL("All"), ...options.outTypes]}
                  onChange={(value) => setFilter("outType", value)}
                  isClearable={false}
                />
              </div>
              <div className="col-6 col-md-4 col-xl-1">
                <label className="form-label">Status</label>
                <SDLReactSelect
                  value={filters.status}
                  options={[ALL("All"), ...options.statuses]}
                  onChange={(value) => setFilter("status", value)}
                  isClearable={false}
                />
              </div>
              <div className="col-12 col-md-4 col-xl-2">
                <label className="form-label">Post Meeting Remarks</label>
                <SDLReactSelect value={remarksFilter} options={REMARKS_FILTERS} onChange={(value) => setRemarksFilter(value || "")} isClearable={false} />
              </div>
            </div>

            {/* ---------- counts ---------- */}
            <div className="odr-cards mb-3">
              {cards.map((card) => {
                // The total card shows every row; the others list only theirs (click again for all).
                const active = card.key === "total" ? cardFilter === "" : cardFilter === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    className={`odr-card is-${card.tone}${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    title={
                      card.key === "total" || active ? "Show all outdoor duties" : `Show only: ${card.label.toLowerCase()}`
                    }
                    onClick={() => {
                      setCardFilter(card.key === "total" || active ? "" : card.key);
                      setTab("list");
                    }}
                  >
                    <i className={`ti ${card.icon}`} aria-hidden="true" />
                    <div>
                      <div className="odr-card-value">{card.value}</div>
                      <div className="odr-card-label">{card.label}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <SDLTabsComponent tabs={TABS} selectedTab={tab} onTabChange={setTab}>
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 my-2">
                <SDLSearch value={search} onChange={setSearch} placeholder="Search outdoor duties..." className="mb-0" />
                <div className="d-flex flex-wrap align-items-center gap-2">
                  {cardFilter && (
                    <span className="odr-filter-pill">
                      {cards.find((c) => c.key === cardFilter)?.label}
                      <button type="button" onClick={() => setCardFilter("")} aria-label="Show all outdoor duties">
                        <i className="ti ti-x" />
                      </button>
                    </span>
                  )}
                  <small className="text-muted">
                    {tab === "list"
                      ? `${visibleRows.length} outdoor duty(s) · click a row for the details and remarks`
                      : `${byEmployee.length} employee(s) · click an employee for their outdoor duties`}
                  </small>
                  <ResetButton onClick={resetFilters} disabled={!filtersChanged} />
                  <ExportExcelButton onClick={handleExport} disabled={busy || !rows.length} />
                </div>
              </div>

              {tab === "list" ? (
                <SDLDataTable
                  data={visibleRows}
                  columns={listColumns}
                  className="eportal-fit-table"
                  tableStyle={{ width: "100%", minWidth: "1150px", tableLayout: "fixed" }}
                  emptyMessage={loading ? " " : "No outdoor duties found for the selected filters."}
                  removableSort
                  onRowClick={(event) => event?.data && setOpenId(event.data.id)}
                />
              ) : (
                <SDLDataTable
                  data={byEmployee}
                  columns={employeeColumns}
                  className="eportal-fit-table"
                  tableStyle={{ width: "100%", minWidth: "1050px", tableLayout: "fixed" }}
                  emptyMessage={loading ? " " : "No outdoor duties found for the selected filters."}
                  removableSort
                  onRowClick={(event) => event?.data && showEmployee(event.data.empCode)}
                />
              )}
            </SDLTabsComponent>
          </div>
        </div>
      )}

      {openId && <OutdoorDutyReportModal requestId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
};

export default OutdoorDutyReport;
