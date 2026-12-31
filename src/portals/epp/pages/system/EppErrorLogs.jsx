import { useCallback, useEffect, useMemo, useState } from "react";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import ModalPortal from "../../../../shared/components/ModalPortal";
import {
  ErrorCodeBadge,
  ErrorLogBody,
  ErrorLogHead,
  ErrorMessageCell,
} from "../../../../shared/components/errorLog/ErrorLogDetails";
import { errorLogMatches } from "../../../../shared/components/errorLog/errorLogFormat";
import { handleError } from "../../../../shared/services/errorHandler";
import { isoToDate, toISODate } from "../../../../shared/utils/formatUtils";
import { getEppErrorLogs } from "../../services/eppErrorLogService";
import EppPageHeader from "../../components/common/EppPageHeader";
import "../../components/common/eppPickerLayout.css";
import "./eppErrorLogs.css";

const todayIso = () => toISODate(new Date());

/** The details popup: the error, who and where, and the query. Esc, ✕, Close or a click outside closes it. */
const ErrorLogPopup = ({ log, logDate, onClose }) => {
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block log-details epp-errlog-modal"
        tabIndex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby="eppErrLogTitle"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        onClick={(event) => event.target === event.currentTarget && onClose()}
      >
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
          <div className="modal-content">
            <div className="modal-header">
              <ErrorLogHead log={log} logDate={logDate} titleId="eppErrLogTitle" />
              <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
            </div>
            <div className="modal-body">
              <ErrorLogBody log={log} />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

/*
 * EPP > System > Reports > Error Logs > Application Error Logs (new: menu proc "app_error_log"; ePortal has the same page,
 * Reports > Application Error Logs). The errors EPP's pages logged on a day (EPPLIVE error log,
 * written by logOracleError on the server), newest first: time, login user, Oracle error code and
 * message. The eye button opens the details: the whole message, the source file, the Oracle
 * backtrace and the query. The date is picked at the top right (today by default, no future dates).
 */
const EppErrorLogs = ({ entry }) => {
  const [date, setDate] = useState(todayIso);
  const [reload, setReload] = useState(0);
  // {key: date + reload, logs, logDate, message}: loading until key matches.
  const [result, setResult] = useState({ key: null, logs: [], logDate: "", message: "" });
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  const key = `${date}#${reload}`;
  const loading = result.key !== key;

  useEffect(() => {
    let active = true;
    getEppErrorLogs(date)
      .then((res) => {
        if (!active) return;
        if (!res?.status) {
          handleError(new Error(res?.message || "Unable to load the error log."), {
            context: "Load EPP error log",
            fallback: "Unable to load the error log.",
          });
          setResult({ key, logs: [], logDate: "", message: res?.message || "Unable to load the error log." });
          return;
        }
        setResult({
          key,
          logs: res.logs || [],
          logDate: res.logDate || "",
          // No log for the date is a normal result: say so in the table.
          message: res.message || "No errors were logged on this date.",
        });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load EPP error log", fallback: "Unable to load the error log." });
        setResult({ key, logs: [], logDate: "", message: error?.message || "Unable to load the error log." });
      });
    return () => {
      active = false;
    };
  }, [date, key]);

  const rows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return keyword ? result.logs.filter((log) => errorLogMatches(log, keyword)) : result.logs;
  }, [result.logs, search]);

  const closePopup = useCallback(() => setSelected(null), []);

  const columns = [
    { field: "time", header: "Time", sortable: true, style: { width: "110px" } },
    { field: "user", header: "Login User", sortable: true, style: { width: "130px" } },
    {
      field: "errorCode",
      header: "Error Code",
      sortable: true,
      body: (row) => <ErrorCodeBadge code={row.errorCode} />,
      style: { width: "130px" },
    },
    { header: "Error Message", body: (row) => <ErrorMessageCell message={row.message || ""} /> },
    {
      header: "Action",
      body: (row) => (
        <button
          type="button"
          className="btn btn-sm btn-outline-primary sdl-icon-btn"
          title="View Details"
          onClick={() => setSelected(row)}
        >
          <i className="ti ti-eye" />
        </button>
      ),
      style: { width: "80px", textAlign: "center" },
    },
  ];

  const isToday = date === todayIso();
  const shownDate = result.logDate || (loading ? "" : "-");

  return (
    <>
      <EppPageHeader
        title={entry?.screen?.name || "Application Error Logs"}
        meta={
          !loading && shownDate ? (
            <span className="epp-errlog-meta">
              {shownDate} · {result.logs.length} {result.logs.length === 1 ? "error" : "errors"}
            </span>
          ) : null
        }
      >
        <div className="epp-mst-actions epp-errlog-actions">
          <div className="epp-errlog-date" title="Log date">
            <SDLCalendar
              value={isoToDate(date)}
              onChange={(value) => {
                const next = value ? toISODate(value) : todayIso();
                setSelected(null);
                setDate(next);
              }}
              allowAllDates
              maxDate={new Date()}
            />
          </div>
          <button
            type="button"
            className="btn btn-outline-secondary epp-errlog-btn"
            onClick={() => {
              setSelected(null);
              setDate(todayIso());
            }}
            disabled={isToday}
            title="Show today's errors"
          >
            Today
          </button>
          <button
            type="button"
            className="btn btn-outline-primary epp-errlog-btn"
            onClick={() => setReload((n) => n + 1)}
            disabled={loading}
            title="Load the log again"
          >
            <i className="ti ti-refresh me-1" />
            Refresh
          </button>
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          <div className="d-flex justify-content-end mb-2">
            <SDLSearch value={search} onChange={setSearch} placeholder="Search time, user, code or message..." />
          </div>

          {loading && <SDLPageLoader />}

          <SDLDataTable
            data={loading ? [] : rows}
            columns={columns}
            loading={false}
            removableSort
            emptyMessage={loading ? " " : search.trim() ? "No errors match your search." : result.message}
          />
        </div>
      </div>

      {selected && <ErrorLogPopup log={selected} logDate={result.logDate} onClose={closePopup} />}
    </>
  );
};

export default EppErrorLogs;
