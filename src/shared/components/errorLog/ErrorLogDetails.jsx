import Badge from "../Badge";
import { formatMessage, getBadgeClass, highlightSql, compactSql } from "./errorLogFormat";
import "./errorLogDetails.css";

/*
 * One error from an application error log (api config/errorLogReader.php), as shown by
 * ePortal > Reports > Application Error Logs and EPP > System > Reports > Error Log:
 * the error code badge for the table, and the details popup's header and body
 * (helpers: errorLogFormat.jsx).
 */

/** Table cell: the error code badge. */
export const ErrorCodeBadge = ({ code }) => <Badge text={code || "-"} className={getBadgeClass(code)} />;

/** Table cell: the message, cut at 80 characters (the whole message in its tooltip). */
export const ErrorMessageCell = ({ message = "" }) => (
  <span title={message}>{message.length > 80 ? `${message.substring(0, 80)}...` : message}</span>
);

/** Popup header: icon, "Error Details", the date and time. */
export const ErrorLogHead = ({ log, logDate, titleId }) => (
  <div className="log-head">
    <span className="log-head-icon">
      <i className="ti ti-alert-triangle" />
    </span>
    <div>
      <h5 className="modal-title" id={titleId}>
        Error Details
      </h5>
      {log && (
        <div className="log-head-sub">
          {logDate} at {log.time || "-"}
        </div>
      )}
    </div>
  </div>
);

/** Popup body: what went wrong, who and where, and the query. */
export const ErrorLogBody = ({ log }) => {
  if (!log) return null;

  return (
    <>
      <div className="log-error">
        {log.errorCode && <span className="log-error-code">{log.errorCode}</span>}
        <div className="log-error-text">{formatMessage(log.message) || "-"}</div>
      </div>

      <dl className="log-facts">
        {[
          ["ti-user", "Login User", log.user],
          ["ti-file-code", "Source File", log.file],
          // Only there when the error came from a procedure.
          ...(log.line ? [["ti-git-branch", "Oracle Backtrace", log.line]] : []),
        ].map(([icon, label, value]) => (
          <div key={label} className="log-fact">
            <i className={`ti ${icon}`} />
            <div>
              <dt>{label}</dt>
              <dd>{value || "-"}</dd>
            </div>
          </div>
        ))}
      </dl>

      {log.sql && (
        <div className="log-sql">
          <div className="log-sql-title">
            <i className="ti ti-database" />
            SQL Query
          </div>
          <pre>{highlightSql(compactSql(log.sql))}</pre>
        </div>
      )}
    </>
  );
};
