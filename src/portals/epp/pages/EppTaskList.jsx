import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import BreadcrumbNav from "../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";
import { notifyError } from "../../../shared/services/alertService";
import { getEppTaskList } from "../services/eppTaskService";
import { EPP_CONTEXT_CHANGED } from "../services/eppContextService";
import { EPP_TASK_TABS } from "../header/eppTaskTabs";
import { EPP_HOME } from "../menu/eppMenuData";
import { eppScreenPage } from "./eppScreens";
import "../header/eppHeader.css";

// Column set per kind (the old task_list.php).
const PERSON_HEADER = {
  auth: "Created By",
  rejected: "Rejected By",
  mine: "Pending With",
};

/*
 * The tasks of one EPP task type (/epp/tasks/:kind/:taskId) for the chosen company and
 * year: waiting for my authorization, my rejected transactions, or my transactions
 * still waiting. "Open" shows the record on its screen (with Authorize / Reject when it
 * is mine to decide), for task types whose screen is built in SDL Hub.
 */
const EppTaskList = () => {
  const { kind, taskId } = useParams();
  // Bumped when the company / year changes in the header, to reload.
  const [version, setVersion] = useState(0);
  const requestKey = `${kind}/${taskId}/${version}`;
  // Result of the last request: {key, data}; loading until it matches the current one.
  const [result, setResult] = useState({ key: null, data: null });

  useEffect(() => {
    let active = true;
    getEppTaskList(kind, taskId)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the tasks.");
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        notifyError(error?.message || "Unable to load the tasks.");
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [kind, taskId, requestKey]);

  useEffect(() => {
    const reload = () => setVersion((v) => v + 1);
    window.addEventListener(EPP_CONTEXT_CHANGED, reload);
    return () => window.removeEventListener(EPP_CONTEXT_CHANGED, reload);
  }, []);

  const loading = result.key !== requestKey;
  const data = result.data;

  if (loading) return <SDLPageLoader />;

  const tab = EPP_TASK_TABS.find((t) => t.key === kind);
  const rows = data?.rows || [];
  const showRemarks = kind !== "mine";
  const canOpen = Boolean(eppScreenPage(data?.task?.proc));
  const colCount = (showRemarks ? 5 : 4) + (canOpen ? 1 : 0);

  // A group heading row before the first task of each task group (as the old list).
  const isNewGroup = (row, index) => Boolean(row.group) && row.group !== rows[index - 1]?.group;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>
            {tab?.label || "Tasks"} - {data?.task?.name || "Task"}{" "}
            <span className={`epp-task-total tone-${tab?.tone || "auth"}`}>{rows.length}</span>
          </h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            ...(data?.task?.module ? [{ text: data.task.module }] : []),
            { text: tab?.label || "Tasks" },
            { text: data?.task?.name || "Task" },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="table-responsive">
            <table className="table epp-task-table mb-0">
              <thead>
                <tr>
                  <th style={{ width: 120 }}>Date</th>
                  <th style={{ width: 140 }}>Transaction No</th>
                  <th>Description</th>
                  <th style={{ width: 200 }}>{PERSON_HEADER[kind] || "Person"}</th>
                  {showRemarks && (
                    <th style={{ width: 240 }}>{kind === "rejected" ? "Rejection Remarks" : "Remarks"}</th>
                  )}
                  {canOpen && <th style={{ width: 90 }} />}
                </tr>
              </thead>
              <tbody>
                {!rows.length && (
                  <tr>
                    <td colSpan={colCount} className="text-center text-muted py-4">
                      {tab?.empty || "No tasks"}
                    </td>
                  </tr>
                )}
                {rows.flatMap((row, index) => {
                  const out = [];
                  if (isNewGroup(row, index)) {
                    out.push(
                      <tr key={`g-${row.id}`} className="epp-task-group-row">
                        <td colSpan={colCount}>{row.group}</td>
                      </tr>,
                    );
                  }
                  out.push(
                    <tr key={row.id}>
                      <td>{row.date}</td>
                      <td>{row.tranCode}</td>
                      <td>{row.description}</td>
                      <td>{row.person || "-"}</td>
                      {showRemarks && (
                        <td className={kind === "rejected" ? "text-danger" : ""}>{row.remarks || "-"}</td>
                      )}
                      {canOpen && (
                        <td className="text-end">
                          <Link to={`/epp/task/${row.id}`} className="btn btn-sm btn-outline-primary">
                            {kind === "auth" ? "Review" : "Open"}
                          </Link>
                        </td>
                      )}
                    </tr>,
                  );
                  return out;
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3">
            <Link to={EPP_HOME} className="btn btn-secondary">
              Back to dashboard
            </Link>
          </div>
        </div>
      </div>
    </>
  );
};

export default EppTaskList;
