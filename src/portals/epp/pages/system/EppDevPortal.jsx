import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import { handleError } from "../../../../shared/services/errorHandler";
import { getDevPortalOptions, getDevPortalQuestion } from "../../services/eppDevPortalService";
import { EPP_HOME } from "../../menu/eppMenuData";
import DevQuestionForm from "./devPortal/DevQuestionForm";
import DevQuestionView from "./devPortal/DevQuestionView";
import DevList from "./devPortal/DevList";
import "../../components/common/eppPickerLayout.css";
import "./devPortal/eppDevPortal.css";

const TABS = [
  { key: "question", label: "Question", icon: "ti ti-message-question" },
  { key: "list", label: "List", icon: "ti ti-list-details" },
];

/*
 * EPP > System > Masters > Development Portal (old development_portal.php).
 * Development points (questions) for EPP / SFM / HRMS:
 *   Question tab  raise a new point (type, title, description, documents); or, for an
 *                 opened point, its details, Add Log / Comments, Close Task and the log
 *   List tab      points by date / type / status, or by Point No; View opens one
 * The search box at the top right opens one of the user's own points, as before.
 * The page opens empty, on a new point.
 */
const EppDevPortal = ({ entry }) => {
  const [options, setOptions] = useState(null);
  const [optionsVersion, setOptionsVersion] = useState(0);
  const [tab, setTab] = useState("question");
  const [listOpened, setListOpened] = useState(false); // the List tab loads the first time it is opened
  const [openId, setOpenId] = useState(null); // the point shown on the Question tab
  // The open point: {key: id, data}; loading until key matches.
  const [result, setResult] = useState({ key: null, data: null });

  /* ---------- options (types, statuses, own points) ---------- */
  useEffect(() => {
    let active = true;
    getDevPortalOptions()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the development portal.");
        if (active) setOptions(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load development portal", fallback: "Unable to load the development portal." });
        setOptions((prev) => prev || { types: [], statuses: [], mine: [], titleMax: 100, descMax: 1000, docMaxFiles: 5 });
      });
    return () => {
      active = false;
    };
  }, [optionsVersion]);

  /* ---------- the open point ---------- */
  useEffect(() => {
    if (!openId) return undefined;
    let active = true;
    getDevPortalQuestion(openId)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the point.");
        if (active) setResult({ key: openId, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load development point", fallback: "Unable to load the point." });
        setResult({ key: openId, data: null });
        setOpenId(null);
      });
    return () => {
      active = false;
    };
  }, [openId]);

  const loading = Boolean(openId) && result.key !== openId;
  const point = openId && !loading ? result.data : null;

  const searchOptions = useMemo(() => options?.mine || [], [options]);

  const showTab = (key) => {
    setTab(key);
    if (key === "list") setListOpened(true);
  };

  const openPoint = (id) => {
    setTab("question");
    setOpenId(id || null);
  };

  // A saved / changed point: show it and refresh the search list.
  const showPoint = (data) => {
    setResult({ key: data.id, data });
    setOpenId(data.id);
    setTab("question");
    setOptionsVersion((v) => v + 1);
  };

  if (options === null) return <SDLPageLoader />;

  const pageTitle = entry?.screen.name || "Development Portal";

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "System" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar epp-dev-toolbar">
            <div className="epp-dev-tabs" role="tablist">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  className={`epp-dev-tab${tab === t.key ? " active" : ""}`}
                  onClick={() => showTab(t.key)}
                >
                  <i className={t.icon} />
                  {t.label}
                </button>
              ))}
            </div>
            <div className="epp-dev-search">
              <SDLReactSelect
                value={openId || ""}
                options={searchOptions}
                onChange={(value) => openPoint(value)}
                placeholder={`Search my points (${searchOptions.length})`}
              />
            </div>
          </div>

          {/* Both tabs stay mounted, so a half-filled form or the list filters survive a tab switch. */}
          <div hidden={tab !== "question"}>
            {loading ? (
              <SDLPageLoader />
            ) : point ? (
              <DevQuestionView
                key={point.id}
                point={point}
                options={options}
                onChanged={showPoint}
                onBack={() => setOpenId(null)}
              />
            ) : (
              <DevQuestionForm options={options} onSaved={showPoint} />
            )}
          </div>
          {listOpened && (
            <div hidden={tab !== "list"}>
              <DevList options={options} onOpen={openPoint} />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppDevPortal;
