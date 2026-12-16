import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import { handleError } from "../../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { getNpd, getNpdViewer } from "../../../services/eppNpdService";
import { ok } from "../../outward/outwardUtils";
import NpdSummary from "./NpdSummary";
import { namesOf, showRange } from "./npdUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../adminTran/eppAdminTran.css";

const FAILED = { failed: true, list: [], maxComment: 0 };

/*
 * EPP > Production > Masters > NPD Viewer (old npd_viewer.php): the progress of the NPDs in progress the user is a stage
 * viewer of, where they comment on the entries. The old page offered a comment only where there was one already.
 */
const EppNpdViewer = ({ entry }) => {
  const [data, setData] = useState(null); // getNpdViewer response | FAILED
  const [record, setRecord] = useState(null); // the open NPD
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let live = true;
    getNpdViewer()
      .then((res) => live && setData(ok(res, "Unable to load the NPDs.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "NPD Viewer", fallback: "Unable to load the NPDs." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const open = async (id) => {
    setLoading(true);
    try {
      setRecord(ok(await getNpd(id), "Unable to load the NPD."));
    } catch (error) {
      handleError(error, { context: "NPD Viewer", fallback: "Unable to load the NPD." });
    } finally {
      setLoading(false);
    }
  };

  const pageTitle = entry?.screen.name || "NPD Viewer";
  if (data === null) return <SDLPageLoader />;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Production" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{record ? `${record.id} - ${record.label}` : "NPDs in Progress"}</h5>
            <div className="epp-mst-actions epp-ct-actions">
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={record?.id || ""}
                  options={data.list.map((r) => ({ value: r.id, label: `${r.id} - ${r.label} (${showRange(r)})` }))}
                  onChange={(next) => next && next !== record?.id && open(next)}
                  placeholder={`NPDs (${data.list.length})`}
                  isClearable={false}
                  isDisabled={loading || data.failed}
                />
              </div>
            </div>
          </div>

          {loading && <SDLPageLoader label="Loading NPD" />}
          {!record && !data.failed && (
            <div className="text-center text-muted py-5">
              {data.list.length
                ? "Select an NPD to see its progress."
                : "You aren't a stage viewer of any NPD in progress."}
            </div>
          )}
          {record && (
            <>
              <div className="epp-atr-facts mb-3">
                {[
                  ["Project Label", record.label],
                  ["Project Timeline", showRange(record)],
                  ["NPD Owner", namesOf([record.owner].filter(Boolean), record.people)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <b>{value || "-"}</b>
                  </div>
                ))}
              </div>
              <NpdSummary key={record.id} record={record} onRecord={setRecord} viewer maxComment={data.maxComment} />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppNpdViewer;
