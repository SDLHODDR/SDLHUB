import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { getNpd } from "../../../services/eppNpdService";
import { ok } from "../../outward/outwardUtils";
import NpdSummary from "./NpdSummary";
import { namesOf, npdStatus, showRange } from "./npdUtils";
import "../../adminTran/eppAdminTran.css";

/*
 * NPD activity task (old npd_act.php), opened from an "act_tran" task: the product's progress, where the owner adds
 * entries to their activities. Their stages are open at first. As before the task stays open.
 */
const EppNpdTask = ({ task }) => {
  const [record, setRecord] = useState(null); // the NPD | { failed }
  const id = task?.tranCode || "";

  useEffect(() => {
    let live = true;
    getNpd(id)
      .then((res) => live && setRecord(ok(res, "Unable to load the NPD.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "NPD Task", fallback: "Unable to load the NPD." });
        setRecord({ failed: true });
      });
    return () => {
      live = false;
    };
  }, [id]);

  const pageTitle = task?.name || "NPD Activity";
  if (record === null) return <SDLPageLoader />;
  const mine = record.failed ? [] : record.stages.filter((s) => s.activities.some((a) => a.canLog)).map((s) => s.id);

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: pageTitle }]} />
      </div>
      <div className="card">
        <div className="card-body">
          {record.failed ? (
            <div className="text-center text-muted py-4">
              This NPD can&apos;t be shown. Open it from your task list.
            </div>
          ) : (
            <>
              <div className="epp-atr-facts mb-3">
                {[
                  ["Product", record.label],
                  ["Timeline", showRange(record)],
                  ["NPD Owner", namesOf([record.owner].filter(Boolean), record.people)],
                  ["Status", npdStatus(record.status).text],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <b>{value || "-"}</b>
                  </div>
                ))}
              </div>
              <NpdSummary record={record} onRecord={setRecord} openStages={mine} />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppNpdTask;
