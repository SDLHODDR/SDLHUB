import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getEppTasks } from "../services/eppTaskService";
import { EPP_CONTEXT_CHANGED } from "../services/eppContextService";
import { useOutsideClose } from "./useOutsideClose";
import { EPP_TASK_TABS } from "./eppTaskTabs";

/*
 * Header tasks icon (as HRMS): the old EPP's three task panels as tabs - tasks waiting for
 * my authorization, my rejected transactions and my transactions waiting for authorization -
 * each by module, with the count per task type. The badge counts authorization tasks.
 */
const EppTasksDropdown = () => {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("auth");
  const [openModules, setOpenModules] = useState({}); // modules start collapsed
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useOutsideClose(open, ref, close);

  const load = useCallback(() => {
    getEppTasks()
      .then((res) => res?.status && setData(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(EPP_CONTEXT_CHANGED, load);
    window.addEventListener("epp-tasks-changed", load);
    return () => {
      window.removeEventListener(EPP_CONTEXT_CHANGED, load);
      window.removeEventListener("epp-tasks-changed", load);
    };
  }, [load]);

  const toggleOpen = () => {
    if (!open) {
      load(); // fresh counts each time it opens
      setOpenModules({}); // and every module collapsed
    }
    setOpen((prev) => !prev);
  };

  const authTotal = data?.auth?.total || 0;
  const current = EPP_TASK_TABS.find((t) => t.key === tab);
  const modules = data?.[tab]?.modules || [];

  return (
    <div className="epp-hdr" ref={ref}>
      <button
        type="button"
        className={`epp-hdr-btn epp-hdr-icon${open ? " open" : ""}`}
        onClick={toggleOpen}
        title="EPP tasks"
        aria-expanded={open}
      >
        <i className="fas fa-tasks" />
        {authTotal > 0 && (
          <span className="epp-hdr-badge">
            {authTotal > 999 ? "999+" : authTotal}
          </span>
        )}
      </button>

      {open && (
        <div
          className="epp-hdr-pop epp-task-pop"
          role="dialog"
          aria-label="EPP tasks"
        >
          <div className="epp-task-tabs" role="tablist">
            {EPP_TASK_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={`epp-task-tab tone-${t.tone}${tab === t.key ? " active" : ""}`}
                onClick={() => setTab(t.key)}
              >
                <span>{t.label}</span>
                <span className="epp-task-tab-count">
                  {data?.[t.key]?.total ?? "–"}
                </span>
              </button>
            ))}
          </div>

          <div className="epp-task-body">
            {!data ? (
              <div className="epp-task-empty">Loading...</div>
            ) : !modules.length ? (
              <div className="epp-task-empty">
                <i className="ti ti-circle-check" />
                {current.empty}
              </div>
            ) : (
              modules.map((module) => {
                const moduleKey = `${tab}-${module.id}`;
                const moduleOpen = Boolean(openModules[moduleKey]);
                return (
                  <div key={module.id} className="epp-task-module">
                    <button
                      type="button"
                      className="epp-task-module-head"
                      onClick={() =>
                        setOpenModules((prev) => ({
                          ...prev,
                          [moduleKey]: !moduleOpen,
                        }))
                      }
                      aria-expanded={moduleOpen}
                    >
                      <i
                        className={`ti ti-chevron-${moduleOpen ? "down" : "right"}`}
                      />
                      <span>{module.name}</span>
                      <span className={`epp-task-total tone-${current.tone}`}>
                        {module.total}
                      </span>
                    </button>
                    {moduleOpen && (
                      <ul>
                        {module.tasks.map((task) => (
                          <li key={task.id}>
                            <Link
                              to={`/epp/tasks/${tab}/${task.id}`}
                              onClick={close}
                            >
                              <span>{task.name}</span>
                              <span className="epp-task-count">
                                {task.count}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default EppTasksDropdown;
