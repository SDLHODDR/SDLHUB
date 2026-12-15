import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  getMenuTrailVersion,
  getPortalMenuTrail,
  subscribeMenuTrail,
} from "../../../shared/components/breadcrumbMenuStore";
import "./authorizationMenu.css";

// Admin page with every open authorization task. The link is shown only to users
// who have it in their menu (Maintenance > Pending Authorizations).
const ALL_TASKS_PATH = "/eportal/pending-authorizations";

// Icon and colour of each task type.
const TASK_STYLES = {
  109: { icon: "ti-calendar-off", tone: "violet" }, // leave
  346: { icon: "ti-ticket", tone: "blue" }, // ticket booking
  349: { icon: "ti-map-pin", tone: "green" }, // outdoor duty
  22: { icon: "ti-message-2", tone: "amber" }, // outdoor duty post remarks
  21: { icon: "ti-message-check", tone: "teal" }, // review of the post remarks
  357: { icon: "ti-door", tone: "pink" }, // conference room
};
const DEFAULT_TASK_STYLE = { icon: "ti-clipboard-check", tone: "slate" };

/*
 * Header authorization icon: same icon and badge as EPP's tasks icon. Opens the list of task
 * types waiting for my authorization, each with its count.
 */
const AuthorizationDropdown = () => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  const tasks = useSelector((state) => state.eportalAuthCounts.data) || [];
  const total = Number(useSelector((state) => state.eportalAuthCounts.subtotal)) || 0;

  // Re-read when the menu loads (it publishes its routes to the menu trail store).
  const menuVersion = useSyncExternalStore(subscribeMenuTrail, getMenuTrailVersion);
  const canSeeAll = useMemo(
    () => getPortalMenuTrail("eportal").some((m) => (m.path || "").toLowerCase() === ALL_TASKS_PATH),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- menuVersion changes when the menu loads
    [menuVersion]
  );

  const close = useCallback(() => setOpen(false), []);

  // Close on a click outside or Esc.
  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) close();
    };
    const handleKey = (event) => {
      if (event.key === "Escape") close();
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, close]);

  return (
    <div ref={wrapperRef} className="authorization-dropdown auth-menu">
      <button
        type="button"
        className="auth-menu__trigger"
        onClick={() => setOpen((prev) => !prev)}
        title="Authorization tasks"
        aria-label={`Authorization tasks, ${total} pending`}
        aria-expanded={open}
      >
        <i className="fas fa-tasks" aria-hidden="true" />
        {total > 0 && <span className="auth-menu-pill">{total > 999 ? "999+" : total}</span>}
      </button>

      {open && (
        <div className="auth-menu__pop" role="dialog" aria-label="Authorization tasks">
          <div className="auth-menu__head">
            <span>Authorization</span>
            <span className="auth-menu__total">{total}</span>
          </div>

          {tasks.length === 0 ? (
            <div className="auth-menu__empty">
              <i className="ti ti-circle-check" aria-hidden="true" />
              No authorization tasks
            </div>
          ) : (
            <ul className="auth-menu__list">
              {tasks.map((task) => {
                const { icon, tone } = TASK_STYLES[task.TASK_ID] || DEFAULT_TASK_STYLE;
                return (
                  <li key={task.TASK_ID}>
                    <Link to={`/eportal/taskauthorization/${task.TASK_ID}`} className="auth-menu__item" onClick={close}>
                      <span className={`auth-menu__icon tone-${tone}`}>
                        <i className={`ti ${icon}`} aria-hidden="true" />
                      </span>
                      <span className="auth-menu__label">{task.TASK_DESC}</span>
                      <span className="auth-menu__count">{task.TOTAL}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {canSeeAll && (
            <Link to={ALL_TASKS_PATH} className="auth-menu__all" onClick={close}>
              <i className="ti ti-list-search" aria-hidden="true" />
              See all authorization tasks
              <i className="ti ti-arrow-right ms-auto" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
};

export default AuthorizationDropdown;
