import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../shared/components/datatable/SDLDataTable";
import { notifyError } from "../../../shared/services/alertService";
import { getEppTaskList } from "../services/eppTaskService";
import { EPP_CONTEXT_CHANGED } from "../services/eppContextService";
import { EPP_TASK_TABS } from "../header/eppTaskTabs";
import { EPP_HOME } from "../menu/eppMenuData";
import { eppScreenPage } from "./eppScreens";
import EppPageHeader from "../components/common/EppPageHeader";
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
  const grouped = rows.some((row) => row.group);
  const columns = [
    { field: "date", header: "Date", style: { width: "120px" }, className: "text-nowrap" },
    { field: "tranCode", header: "Transaction No", style: { width: "140px" } },
    { field: "description", header: "Description" },
    {
      field: "person",
      header: PERSON_HEADER[kind] || "Person",
      style: { width: "200px" },
      body: (r) => r.person || "-",
    },
    showRemarks && {
      field: "remarks",
      header: kind === "rejected" ? "Rejection Remarks" : "Remarks",
      style: { width: "240px" },
      className: kind === "rejected" ? "text-danger" : "",
      body: (r) => r.remarks || "-",
    },
    canOpen && {
      header: "",
      style: { width: "90px" },
      className: "text-center",
      body: (r) => (
        <Link to={`/epp/task/${r.id}`} className="btn btn-sm btn-outline-primary">
          {kind === "auth" ? "Review" : "Open"}
        </Link>
      ),
    },
  ].filter(Boolean);

  return (
    <>
      <EppPageHeader
        title={`${tab?.label || "Tasks"} - ${data?.task?.name || "Task"}`}
        meta={<span className={`epp-task-total tone-${tab?.tone || "auth"}`}>{rows.length}</span>}
      />

      <div className="card">
        <div className="card-body">
          <SDLDataTable
            data={rows}
            columns={columns}
            dataKey="id"
            rows={25}
            tableStyle={{ width: "100%", minWidth: 0 }}
            emptyMessage={tab?.empty || "No tasks"}
            // A heading row before each task group's tasks (as the old list); rows come grouped.
            {...(grouped && {
              rowGroupMode: "subheader",
              groupRowsBy: "group",
              rowGroupHeaderTemplate: (row) => <span className="epp-task-group">{row.group}</span>,
            })}
          />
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
