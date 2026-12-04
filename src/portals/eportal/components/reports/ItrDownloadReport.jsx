import { useEffect, useMemo, useState } from "react";
import SDLSelect from "../../../../shared/components/form/SDLSelect";
import ResetButton from "../../../../shared/components/buttons/ResetButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import {
  getItrDownloadReport,
  exportItrDownloadReport,
} from "../../services/itrDownloadReportService";
import { notifyError, notifyInfo } from "../../../../shared/services/alertService";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import "../../assets/css/wideContentPages.css";
import "../../assets/css/itrDownloadReport.css";
import EportalPageLoader from "../loader/EportalPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { toISODate, isoToDate } from "../../../../shared/utils/formatUtils";
import ExportExcelButton from "../../../../shared/components/buttons/ExportExcelButton";

/*
 * ITR Download Report (admin): who downloaded which ITR documents /
 * declarations, for whom, and when. Every download from "Download ITR
 * Documents" is logged in EPT_ITR_DOWNLOAD_LOG; this page lists and exports it.
 *
 * Layout: filters -> summary (Success / Failed also filter the table) ->
 * history table with its own search and Export Excel.
 */

const EMPTY_FILTERS = {
  financial_year: "",
  emp_code: "",
  download_type: "",
  from_date: "",
  to_date: "",
};

const EMPTY_SUMMARY = {
  total_downloads: 0,
  unique_users: 0,
  success_count: 0,
  failed_count: 0,
};

// Financial years as the log stores them ("25-26"): the current one (from
// April) and the four before it, so the list never goes stale.
const financialYears = () => {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return Array.from({ length: 5 }, (_, i) => {
    const y = start - i;
    return {
      value: `${String(y % 100).padStart(2, "0")}-${String((y + 1) % 100).padStart(2, "0")}`,
      label: `${y}-${String((y + 1) % 100).padStart(2, "0")}`,
    };
  });
};

const TYPE_LABEL = { single: "Single Employee", all: "All Employees" };
const CATEGORY_LABEL = { documents: "ITR Documents", declaration: "ITR Declaration" };

const isSuccess = (row) => String(row.STATUS || "").toUpperCase() === "SUCCESS";

const ItrDownloadReport = () => {
  const portal = getPortalFromPath(location.pathname);
  const portalHome = `/${portal.key}/dashboard`;

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [errors, setErrors] = useState({}); // inline only (ePortal form standard)
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [rows, setRows] = useState([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState(""); // "", "success", "failed"

  const fyOptions = useMemo(() => financialYears(), []);

  /* ---------- Load ---------- */

  const applyResult = (res) => {
    if (res?.status) {
      setRows(res.data?.data || []);
      setSummary(res.data?.summary || EMPTY_SUMMARY);
    } else {
      notifyError(res?.message || "Failed to load report");
    }
  };

  const loadReport = async (activeFilters) => {
    setLoading(true);
    try {
      applyResult(await getItrDownloadReport(activeFilters));
    } catch (err) {
      handleError(err, { context: "Load ITR download report", fallback: "Failed to load report" });
    } finally {
      setLoading(false);
    }
  };

  // First load: the whole history, newest first.
  useEffect(() => {
    let active = true;
    getItrDownloadReport(EMPTY_FILTERS)
      .then((res) => active && applyResult(res))
      .catch((err) => active && handleError(err, { context: "Load ITR download report", fallback: "Failed to load report" }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  /* ---------- Filters ---------- */

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "emp_code" || name === "download_type") {
      setErrors((prev) => ({ ...prev, emp_code: "" }));
    }
    setFilters((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "download_type" && value === "all" ? { emp_code: "" } : {}),
    }));
  };

  const handleFromDateChange = (date) => {
    const from = toISODate(date);
    setFilters((prev) => ({
      ...prev,
      from_date: from,
      to_date: from && prev.to_date && from > prev.to_date ? "" : prev.to_date,
    }));
  };

  const handleToDateChange = (date) => {
    setFilters((prev) => ({ ...prev, to_date: toISODate(date) }));
    setErrors((prev) => ({ ...prev, to_date: "" }));
  };

  const validateFilters = () => {
    const next = {};
    if (filters.download_type === "single" && !(filters.emp_code || "").trim()) {
      next.emp_code = "Employee Code is required for a single employee download.";
    }
    if (filters.from_date && filters.to_date && filters.from_date > filters.to_date) {
      next.to_date = "To Date cannot be before From Date.";
    }
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid();
      return false;
    }
    return true;
  };

  const handleSearch = () => {
    if (!validateFilters()) return;
    setStatusFilter("");
    loadReport(filters);
  };

  // Harmless, so no confirmation popup: clear everything and reload.
  const handleReset = () => {
    setFilters(EMPTY_FILTERS);
    setErrors({});
    setGlobalFilter("");
    setStatusFilter("");
    loadReport(EMPTY_FILTERS);
  };

  /* ---------- Export ---------- */

  const handleExport = async () => {
    if (!validateFilters()) return;
    setExporting(true);
    try {
      // With no matching records the backend answers "none" (no empty Excel).
      const result = await exportItrDownloadReport(filters);
      if (result?.data?.action === "none") {
        notifyInfo(result.message || "No download records found for the selected filters.", "No Records");
      } else if (!result?.status) {
        notifyError(result?.message || "Failed to export report");
      }
    } catch (err) {
      notifyError(err?.message || "Failed to export report");
    } finally {
      setExporting(false);
    }
  };

  /* ---------- Table data ---------- */

  const visibleRows = useMemo(() => {
    const keyword = globalFilter.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter === "success" && !isSuccess(row)) return false;
      if (statusFilter === "failed" && isSuccess(row)) return false;
      if (!keyword) return true;
      return [
        row.DOWNLOAD_TIME, row.EMP_CODE, row.EMP_NAME, row.TARGET_EMP_CODE, row.TARGET_EMP_NAME,
        TYPE_LABEL[row.DOWNLOAD_TYPE], CATEGORY_LABEL[row.DOWNLOAD_CATEGORY], row.FINANCIAL_YEAR,
        row.FILE_NAME, row.STATUS, row.BROWSER_NAME, row.IP_ADDRESS,
      ].some((v) => String(v ?? "").toLowerCase().includes(keyword));
    });
  }, [rows, globalFilter, statusFilter]);

  const filtersActive =
    Object.values(filters).some(Boolean) || Boolean(globalFilter) || Boolean(statusFilter);

  /* ---------- Cells ---------- */

  const person = (code, name) => (
    <div className="idr-person">
      <span className="idr-name">{name || code || "–"}</span>
      {name && code && <span className="idr-sub">{code}</span>}
    </div>
  );

  const whenBody = (row) => {
    const [date, time] = String(row.DOWNLOAD_TIME || "").split(" ");
    return (
      <div className="idr-when">
        <span className="idr-name">{date}</span>
        <span className="idr-sub">{time}</span>
      </div>
    );
  };

  const forBody = (row) =>
    row.DOWNLOAD_TYPE === "all" || row.TARGET_EMP_CODE === "ALL" ? (
      <span className="idr-chip idr-chip-all">
        <i className="ti ti-users" /> All Employees
      </span>
    ) : (
      person(row.TARGET_EMP_CODE, row.TARGET_EMP_NAME)
    );

  const fileBody = (row) => (
    <span className="idr-file-name" title={row.FILE_NAME}>{row.FILE_NAME || "–"}</span>
  );

  const sizeBody = (row) =>
    row.FILE_SIZE_MB != null && row.FILE_SIZE_MB !== "" ? Number(row.FILE_SIZE_MB).toFixed(2) : "–";

  const statusBody = (row) => {
    const ok = isSuccess(row);
    return (
      <span className={`idr-status ${ok ? "idr-ok" : "idr-fail"}`} title={!ok && row.REMARKS ? row.REMARKS : undefined}>
        <span className="idr-dot" />
        {ok ? "Success" : "Failed"}
        {!ok && row.REMARKS && <i className="ti ti-info-circle" />}
      </span>
    );
  };

  // Same columns and headings as before the redesign.
  const columns = [
    { field: "DOWNLOAD_TS", header: "Date Time", body: whenBody, sortable: true, style: { width: "10%" } },
    { field: "EMP_CODE", header: "Employee", body: (r) => person(r.EMP_CODE, r.EMP_NAME), sortable: true, style: { width: "13%" } },
    { field: "TARGET_EMP_CODE", header: "Target Employee", body: forBody, sortable: true, style: { width: "13%" } },
    { field: "DOWNLOAD_TYPE", header: "Type", body: (r) => TYPE_LABEL[r.DOWNLOAD_TYPE] || r.DOWNLOAD_TYPE || "–", sortable: true, style: { width: "9%" } },
    { field: "FINANCIAL_YEAR", header: "Financial Year", sortable: true, style: { width: "8%" } },
    { field: "FILE_NAME", header: "File Name", body: fileBody, style: { width: "16%" } },
    { field: "FILE_SIZE_MB", header: "Size (MB)", body: sizeBody, sortable: true, style: { width: "7%" } },
    { field: "STATUS", header: "Status", body: statusBody, sortable: true, style: { width: "8%" } },
    { field: "BROWSER_NAME", header: "Browser", body: (r) => r.BROWSER_NAME || "–", style: { width: "8%" } },
    { field: "IP_ADDRESS", header: "IP Address", body: (r) => r.IP_ADDRESS || "–", style: { width: "8%" } },
  ];

  const emptyState = loading ? (
    " "
  ) : (
    <div className="idr-empty">
      <div className="idr-empty-icon">
        <i className="ti ti-file-search" />
      </div>
      <div className="idr-empty-title">No downloads found</div>
      <div className="idr-empty-text">
        {filtersActive ? "No downloads match the selected filters." : "No ITR downloads have been recorded yet."}
      </div>
      {filtersActive && (
        <button type="button" className="btn btn-link btn-sm idr-empty-reset" onClick={handleReset}>
          Clear filters
        </button>
      )}
    </div>
  );

  /* ---------- Summary tiles ---------- */

  const tiles = [
    { key: "", label: "Total Downloads", value: summary.total_downloads, icon: "ti-download", tone: "total" },
    { key: null, label: "Unique Users", value: summary.unique_users, icon: "ti-users", tone: "users" },
    { key: "success", label: "Successful", value: summary.success_count, icon: "ti-circle-check", tone: "ok" },
    { key: "failed", label: "Failed", value: summary.failed_count, icon: "ti-alert-triangle", tone: "fail" },
  ];

  return (
    <div className="eportal-wide-page idr-page">
      {(loading || exporting) && <EportalPageLoader />}

      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>ITR Download Report</h4>
            <h6 className="idr-subtitle">Who downloaded which ITR documents, for whom, and when</h6>
          </div>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "ITR Download Report" }]} />
      </div>

      {/* Filters */}
      <div className="card idr-card mb-3">
        <div className="card-body">
          <div className="row g-3 align-items-start">
            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">Financial Year</label>
              <SDLSelect className="form-select" name="financial_year" value={filters.financial_year} onChange={handleChange}>
                <option value="">All years</option>
                {fyOptions.map((fy) => (
                  <option key={fy.value} value={fy.value}>{fy.label}</option>
                ))}
              </SDLSelect>
            </div>

            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">Download Type</label>
              <SDLSelect className="form-select" name="download_type" value={filters.download_type} onChange={handleChange}>
                <option value="">All types</option>
                <option value="single">Single Employee</option>
                <option value="all">All Employees</option>
              </SDLSelect>
            </div>

            {filters.download_type !== "all" && (
              <div className="col-12 col-sm-6 col-lg-2">
                <label className="form-label">
                  Employee Code
                  {filters.download_type === "single" && <> <span className="text-danger">*</span></>}
                </label>
                <input
                  type="text"
                  className={`form-control ${errors.emp_code ? "is-invalid" : ""}`}
                  name="emp_code"
                  value={filters.emp_code}
                  onChange={handleChange}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  placeholder="e.g. 00575"
                  maxLength={10}
                />
                {errors.emp_code && <div className="invalid-feedback d-block">{errors.emp_code}</div>}
                {!errors.emp_code && <div className="idr-hint">Downloaded by or for this employee</div>}
              </div>
            )}

            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">From Date</label>
              <SDLCalendar
                value={isoToDate(filters.from_date)}
                onChange={handleFromDateChange}
                allowAllDates
                maxDate={new Date()}
              />
            </div>

            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">To Date</label>
              <SDLCalendar
                value={isoToDate(filters.to_date)}
                onChange={handleToDateChange}
                className={`datepickers customdatePics ${errors.to_date ? "p-invalid" : ""}`}
                allowAllDates
                minDate={filters.from_date ? isoToDate(filters.from_date) : undefined}
                maxDate={new Date()}
              />
              {errors.to_date && <div className="invalid-feedback d-block">{errors.to_date}</div>}
            </div>

            <div className="col-12 col-lg-2 idr-actions">
              <label className="form-label d-none d-lg-block">&nbsp;</label>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-primary idr-btn" onClick={handleSearch}>
                  <i className="ti ti-search me-1" /> Search
                </button>
                <ResetButton onClick={handleReset} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Summary: Total / Successful / Failed also filter the table */}
      <div className="idr-tiles mb-3">
        {tiles.map((t) => {
          const clickable = t.key !== null;
          const active = clickable && statusFilter === t.key;
          const Tag = clickable ? "button" : "div";
          return (
            <Tag
              key={t.label}
              type={clickable ? "button" : undefined}
              className={`idr-tile idr-tone-${t.tone} ${clickable ? "idr-tile-click" : ""} ${active ? "idr-tile-on" : ""}`}
              onClick={clickable ? () => setStatusFilter(t.key) : undefined}
              title={clickable ? `Show ${t.key ? t.label.toLowerCase() : "all"} downloads` : undefined}
            >
              <span className="idr-tile-icon"><i className={`ti ${t.icon}`} /></span>
              <span className="idr-tile-text">
                <span className="idr-tile-value">{t.value ?? 0}</span>
                <span className="idr-tile-label">{t.label}</span>
              </span>
            </Tag>
          );
        })}
      </div>

      {/* History */}
      <div className="card idr-card">
        <div className="idr-table-head">
          <div className="idr-table-title">
            <h6 className="mb-0">Download History</h6>
            <span className="idr-count">
              {visibleRows.length} {visibleRows.length === 1 ? "record" : "records"}
              {statusFilter && (
                <button type="button" className="idr-filter-tag" onClick={() => setStatusFilter("")}>
                  {statusFilter === "success" ? "Successful" : "Failed"} only <i className="ti ti-x" />
                </button>
              )}
            </span>
          </div>
          <div className="idr-table-tools">
            <div className="idr-search">
              <SDLSearch value={globalFilter} onChange={setGlobalFilter} placeholder="Search name, code, file…" />
            </div>
            <ExportExcelButton
              className="idr-btn"
              onClick={handleExport}
              busy={exporting}
              title="Export the downloads matching the filters above to Excel"
            />
          </div>
        </div>

        <div className="card-body pt-0">
          <SDLDataTable
            data={visibleRows}
            columns={columns}
            loading={false}
            emptyMessage={emptyState}
            className="idr-table"
            tableStyle={{ width: "100%", minWidth: "1100px", tableLayout: "fixed" }}
            sortField="DOWNLOAD_TS"
            sortOrder={-1}
          />
        </div>
      </div>
    </div>
  );
};

export default ItrDownloadReport;
