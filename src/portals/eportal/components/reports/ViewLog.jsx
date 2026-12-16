import { useEffect, useMemo, useState } from "react";

import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";

import { getErrorLogs } from "../../services/logService";
import { notifyError } from "../../../../shared/services/alertService";
import "../../assets/css/viewLog.css";
import Badge from "../../../../shared/components/Badge";

import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import "../../assets/css/wideContentPages.css";
import EportalPageLoader from "../loader/EportalPageLoader";
import { toISODate, isoToDate } from "../../../../shared/utils/formatUtils";

/**
 * SQL for the details popup: columns run on across the width and only the main clauses
 * start a new line, so the whole query fits without scrolling. A query with "--" comments
 * is left as it is (joining its lines would comment out the rest).
 */
const compactSql = (sql = "") => {
  if (sql.includes("--")) return sql;

  let depth = 0;

  return sql
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      / ?(?:[()]|\b(?:FROM|WHERE|GROUP BY|ORDER BY|HAVING|UNION|SET|VALUES|(?:(?:LEFT|RIGHT|FULL|INNER|CROSS) (?:OUTER )?)?JOIN)\b)/gi,
      (part) => {
        const word = part.trim();
        if (word === "(") depth += 1;
        if (word === ")") depth -= 1;
        if (word === "(" || word === ")" || depth > 0) return part;
        return `\n${word}`;
      },
    )
    .trim();
};

const ViewLog = () => {
  /* ==========================================
        TODAY
    ========================================== */

  const today = new Date().toISOString().split("T")[0];

  /* ==========================================
        STATE
    ========================================== */

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");

  const [selectedDate, setSelectedDate] = useState(today);

  const [logDate, setLogDate] = useState("");
  // Shown in the table when a date has no logs (e.g. "No errors were logged on 02-Nov-2026.")
  const [emptyMessage, setEmptyMessage] = useState("No log records found.");

  const [selectedLog, setSelectedLog] = useState(null);

	// Get current portal dynamically
	const portal = getPortalFromPath(location.pathname);
	const portalHome = `/${portal.key}/dashboard`;

  /* ==========================================
        INITIAL LOAD
    ========================================== */

  useEffect(() => {
    loadLogs(today);
  }, []);

  /**
   * SDLCalendar date change
   */
  const handleDateChange = (date) => {
    const formattedDate =
      toISODate(date);

    setSelectedDate(formattedDate);
  };

  /* ==========================================
        LOAD LOGS
    ========================================== */

  const loadLogs = async (date = selectedDate) => {
    setLoading(true);

    try {
      const response = await getErrorLogs(date);

      if (response.status) {
        setLogs(response.logs || []);

        // No logs for the date is a normal result, not an error: say so in the table.
        setEmptyMessage(response.message || "No errors were logged on this date.");

        setLogDate(response.logDate || date);
      } else {
        notifyError(response.message || "Unable to fetch logs.");

        setLogs([]);
      }
    } catch (error) {
      notifyError(error.message);

      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  /* ==========================================
        SEARCH
    ========================================== */

  const filteredLogs = useMemo(() => {
    if (!searchQuery.trim()) {
      return logs;
    }

    const keyword = searchQuery.toLowerCase();

    return logs.filter(
      (log) =>
        (log.time || "").toLowerCase().includes(keyword) ||
        (log.user || "").toLowerCase().includes(keyword) ||
        (log.errorCode || "").toLowerCase().includes(keyword) ||
        (log.message || "").toLowerCase().includes(keyword),
    );
  }, [logs, searchQuery]);

  /* ==========================================
        BADGE COLOR
    ========================================== */

  const getBadgeClass = (code = "") => {
    switch (code) {
      case "ORA-12899":
        return "bg-danger";

      case "ORA-01400":
        return "bg-warning text-dark";

      case "ORA-00001":
        return "bg-info";

      case "ORA-00942":
        return "bg-primary";

      case "ORA-06502":
        return "bg-dark";

      default:
        return "bg-secondary";
    }
  };

  /* ==========================================
        FORMAT MESSAGE
    ========================================== */

  const formatMessage = (message = "") => {
    return message
      .replace(/^ORA-\d+:\s*/i, "")
      .replace("(actual:", "\n\nActual :")
      .replace("maximum:", "Maximum :")
      .replace(")", "");
  };

  /* ==========================================
        ERROR BADGE
    ========================================== */

  const errorBadge = (rowData) => (
    <Badge
      text={rowData.errorCode || "-"}
      className={getBadgeClass(rowData.errorCode)}
    />
  );

  /* ==========================================
        MESSAGE COLUMN
    ========================================== */

  const messageBody = (rowData) => {
    const msg = rowData.message || "";

    return (
      <span title={msg}>
        {msg.length > 80 ? msg.substring(0, 80) + "..." : msg}
      </span>
    );
  };

  /* ==========================================
        VIEW DETAILS BUTTON
    ========================================== */

  const actionBody = (rowData) => (
    <button
      className="btn btn-sm btn-outline-primary sdl-icon-btn"
      title="View Details"
      onClick={() => setSelectedLog(rowData)}
      data-bs-toggle="modal"
      data-bs-target="#logModal"
    >
      <i className="ti ti-eye"></i>
    </button>
  );

  /* ==========================================
        TABLE COLUMNS
    ========================================== */

  const columns = [
    {
      field: "time",
      header: "Time",
      sortable: true,
      style: {
        width: "120px",
      },
    },

    {
      field: "user",
      header: "Login User",
      sortable: true,
      style: {
        width: "140px",
      },
    },

    {
      header: "Error Code",
      body: errorBadge,
      sortable: true,
      style: {
        width: "130px",
      },
    },

    {
      header: "Error Message",
      body: messageBody,
    },

    {
      header: "Action",
      body: actionBody,
      style: {
        width: "90px",
        textAlign: "center",
      },
    },
  ];

  return (
    <>
      {loading && <EportalPageLoader />}
      {/* ================= PAGE HEADER ================= */}

      <div className="page-header">
        <div className="page-title">
          <h4>Application Error Logs</h4>

          <h6>View application errors generated by the ePortal system</h6>
        </div>

        <BreadcrumbNav
          items={[
            {
              text: "Home",
              link: portalHome,
            },
            {
              text: "Application Logs",
            },
          ]}
        />
      </div>

      {/* ================= CARD ================= */}

      <div className="card eportal-wide-card">
        <div className="card-body">
          {/* ================= FILTERS ================= */}

          <div className="row g-2 align-items-end mb-3">
            <div className="col-lg-3 col-md-4">
              <label className="form-label fw-semibold">Log Date</label>

               <SDLCalendar
                value={isoToDate(selectedDate)}
                onChange={handleDateChange}
                allowAllDates={true}
                maxDate={new Date()}
              />
            </div>

            <div className="col-lg-3 col-md-4 d-flex align-items-end gap-2">
              <button
                className="btn btn-primary view-log-filter-button"
                onClick={() => loadLogs(selectedDate)}
              >
                <i className="ti ti-search me-1"></i>
                Load Logs
              </button>

              <button
                className="btn btn-outline-secondary view-log-filter-button"
                onClick={() => {
                  setSelectedDate(today);

                  loadLogs(today);
                }}
              >
                Today
              </button>
            </div>

            <div className="col-lg-auto col-md-4">
              <SDLSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search Logs..."
              />
            </div>

            <div className="col-lg d-flex align-items-end justify-content-end">
              <button
                className="btn btn-outline-primary view-log-filter-button"
                onClick={() => loadLogs(selectedDate)}
              >
                <i className="ti ti-refresh me-1"></i>
                Refresh
              </button>
            </div>
          </div>

          {/* ================= SUMMARY ================= */}

          <div className="row mb-3">
            <div className="col-md-6">
              <div>
                Showing Logs For :
                <strong className="ms-2">{logDate || "-"}</strong>
                  &nbsp;&nbsp;&nbsp;Total Errors : {filteredLogs.length}
              </div>
            </div>
          </div>
          {/* ================= TABLE ================= */}

          <SDLDataTable
            data={filteredLogs}
            columns={columns}
            loading={false}
            removableSort
            emptyMessage={loading ? " " : emptyMessage}
          />
        </div>
      </div>

      {/* ================= MODAL ================= */}

      <div
        className="modal fade"
        id="logModal"
        tabIndex="-1"
        aria-hidden="true"
      >
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">Error Details</h5>

              <button
                type="button"
                aria-label="Close"
                className="close"
                data-bs-dismiss="modal"
              ><span aria-hidden="true">×</span></button>
            </div>

            <div className="modal-body">
              {selectedLog && (
                <>
                  <dl className="log-facts">
                    {[
                      ["Log Date", logDate],
                      ["Error Time", selectedLog.time],
                      ["Login User", selectedLog.user],
                      ["Error Code", errorBadge(selectedLog)],
                      ["Source File", selectedLog.file],
                      ["Oracle Backtrace", selectedLog.line],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value || "-"}</dd>
                      </div>
                    ))}
                  </dl>

                  <h6 className="log-block-title">Error Message</h6>
                  <div className="log-text log-text-error">
                    {formatMessage(selectedLog.message)}
                  </div>

                  {selectedLog.sql && (
                    <>
                      <h6 className="log-block-title">SQL Query</h6>
                      <pre className="log-text log-text-sql">
                        {compactSql(selectedLog.sql)}
                      </pre>
                    </>
                  )}
                </>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" data-bs-dismiss="modal">
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ViewLog;
