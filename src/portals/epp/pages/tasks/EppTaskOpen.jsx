import { createElement, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { getEppTask } from "../../services/eppTaskService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { eppScreenPage } from "../eppScreens";

/*
 * One EPP task opened from the task list (/epp/task/:id): the task's screen (its old page,
 * BCS_TASK_MASTER.PROG_URL) showing the record, with Authorize / Reject on top. Works for
 * authorizers who don't have that screen in their menu.
 */
const EppTaskOpen = () => {
  const { id } = useParams();
  const [result, setResult] = useState({ id: null, task: null });

  useEffect(() => {
    let active = true;
    getEppTask(id)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the task.");
        if (active) setResult({ id, task: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load task", fallback: "Unable to load the task." });
        setResult({ id, task: null });
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (result.id !== id) return <SDLPageLoader />;

  const task = result.task;
  const Page = task ? eppScreenPage(task.proc) : null;

  if (!Page) {
    return (
      <div className="card mt-3">
        <div className="card-body text-center py-5">
          <p className="text-muted mb-3">
            {task ? `"${task.name || task.group}" can't be opened here yet.` : "This task can't be opened."}
          </p>
          <Link to={EPP_HOME} className="btn btn-secondary">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<SDLPageLoader />}>
      {/* Pages are fixed lazy() modules from eppScreens.js, picked by the task's screen. */}
      {createElement(Page, { key: task.id, task, onTaskChange: (next) => setResult({ id, task: next }) })}
    </Suspense>
  );
};

export default EppTaskOpen;
