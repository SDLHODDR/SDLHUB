import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getMyApprovals } from "../../../services/dashboardService";
import { getErrorMessage, isCancelledError } from "../../../../../shared/services/errorHandler";
import { taskPagePath, taskStyle } from "../../../authorization/taskStyles";
import "../../../authorization/authorizationMenu.css";
import "./approvalsInbox.css";

/*
 * Approvals inbox: every request waiting for me (leave, outdoor duty, ticket booking,
 * conference room ...) in one list, oldest first, with who raised it and how long it has
 * waited. The same tasks as the header's task icon. Each row opens that task type's page.
 * Shown only when something is waiting, to employees whose profile has the "approvals"
 * dashboard card (EPT_DASH_MASTER). The header button collapses it; that choice is kept
 * in this browser.
 */

const COLLAPSED_KEY = "eportal.dashboard.approvalsCollapsed";

const readCollapsed = () => {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};

// Rows shown before "Show all".
const FIRST_ROWS = 6;

const ageLabel = (days) => {
  if (days <= 0) return "Today";
  if (days === 1) return "1 day";
  return `${days} days`;
};

const ApprovalsInbox = () => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [typeFilter, setTypeFilter] = useState(0); // 0 = all types
  const [showAll, setShowAll] = useState(false);
  const [reload, setReload] = useState(0);
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((was) => {
      const next = !was;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Storage blocked (private window): the choice lasts for this page only.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;

    getMyApprovals()
      .then((res) => {
        if (!active) return;
        if (res?.status) {
          setTasks(Array.isArray(res.data?.tasks) ? res.data.tasks : []);
          setError("");
        } else {
          setError(res?.message || "Unable to load your approvals.");
        }
      })
      .catch((err) => {
        if (active && !isCancelledError(err)) {
          setError(getErrorMessage(err, "Unable to load your approvals."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reload]);

  const refresh = useCallback(() => {
    setLoading(true);
    setReload((n) => n + 1);
  }, []);

  // Task types present, with their counts, in the order they first appear (oldest first).
  const types = useMemo(() => {
    const map = new Map();
    tasks.forEach((t) => {
      const entry = map.get(t.taskId) || { taskId: t.taskId, taskName: t.taskName, count: 0 };
      entry.count += 1;
      map.set(t.taskId, entry);
    });
    return [...map.values()];
  }, [tasks]);

  // A filter for a type that is no longer there (all approved) falls back to all.
  const activeType = types.some((t) => t.taskId === typeFilter) ? typeFilter : 0;
  const filtered = activeType ? tasks.filter((t) => t.taskId === activeType) : tasks;
  const visible = showAll ? filtered : filtered.slice(0, FIRST_ROWS);
  const overdue = tasks.filter((t) => t.overdue).length;

  // Nothing waiting: no card (most employees have nothing to approve).
  if (!loading && !error && tasks.length === 0) return null;
  if (loading && tasks.length === 0) return null;

  return (
    <div className={`card shadow-sm border-0 mb-0 approvals-inbox${collapsed ? " is-collapsed" : ""}`}>
      <div className="card-header bg-white d-flex flex-wrap align-items-center gap-2">
        <h6 className="fw-semibold mb-0 me-auto">
          <i className="ti ti-inbox me-1 text-primary" aria-hidden="true" />
          Waiting for your approval
          {error ? (
            // Not "0": the list could not be loaded (shown even when the card is collapsed).
            <span className="ai-error-pill" title={error}>
              <i className="ti ti-alert-triangle me-1" aria-hidden="true" />
              Could not load
            </span>
          ) : (
            <span className="ai-total">{tasks.length}</span>
          )}
          {!error && overdue > 0 && (
            <span className="ai-overdue-pill" title="Past the due date">
              {overdue} overdue
            </span>
          )}
        </h6>
        <button
          type="button"
          className="btn btn-sm btn-light ai-refresh"
          onClick={refresh}
          disabled={loading}
          title="Refresh"
          aria-label="Refresh approvals"
        >
          <i className={`ti ti-refresh${loading ? " ai-spin" : ""}`} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-light ai-collapse"
          onClick={toggleCollapsed}
          title={collapsed ? "Expand" : "Collapse"}
          aria-label={collapsed ? "Expand approvals" : "Collapse approvals"}
          aria-expanded={!collapsed}
          aria-controls="approvals-inbox-body"
        >
          <i className={`ti ${collapsed ? "ti-chevron-down" : "ti-chevron-up"}`} aria-hidden="true" />
        </button>
      </div>

      <div className="card-body p-0" id="approvals-inbox-body" hidden={collapsed}>
        {error && <div className="text-danger small px-3 py-2">{error}</div>}

        {types.length > 1 && (
          <div className="ai-chips" role="tablist" aria-label="Filter by request type">
            <button
              type="button"
              role="tab"
              aria-selected={activeType === 0}
              className={`ai-chip${activeType === 0 ? " active" : ""}`}
              onClick={() => setTypeFilter(0)}
            >
              All <span>{tasks.length}</span>
            </button>
            {types.map((t) => (
              <button
                key={t.taskId}
                type="button"
                role="tab"
                aria-selected={activeType === t.taskId}
                className={`ai-chip${activeType === t.taskId ? " active" : ""}`}
                onClick={() => setTypeFilter(t.taskId)}
              >
                {t.taskName} <span>{t.count}</span>
              </button>
            ))}
          </div>
        )}

        <ul className="ai-list">
          {visible.map((t) => {
            const { icon, tone } = taskStyle(t.taskId);
            return (
              <li key={t.id}>
                <Link to={taskPagePath(t.taskId)} className={`ai-row${t.overdue ? " is-overdue" : ""}`}>
                  <span className={`auth-menu__icon tone-${tone}`}>
                    <i className={`ti ${icon}`} aria-hidden="true" />
                  </span>
                  <span className="ai-main">
                    <span className="ai-title">{t.taskName}</span>
                    <span className="ai-details" title={t.details}>{t.details}</span>
                    {t.raisedBy && (
                      <span className="ai-by">
                        {t.raisedByName || t.raisedBy} ({t.raisedBy}) · {t.createdOn}
                      </span>
                    )}
                  </span>
                  <span className="ai-age">
                    <span className="ai-age-days">{ageLabel(t.ageDays)}</span>
                    {t.overdue ? (
                      <span className="ai-due ai-due--late">Overdue</span>
                    ) : (
                      t.dueOn && <span className="ai-due">Due {t.dueOn}</span>
                    )}
                  </span>
                  <i className="ti ti-chevron-right ai-go" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>

        {filtered.length > FIRST_ROWS && (
          <button type="button" className="ai-more" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show less" : `Show all ${filtered.length}`}
          </button>
        )}
      </div>
    </div>
  );
};

export default ApprovalsInbox;
