import { useEffect, useState } from "react";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { getChangeLog } from "../../services/eppChangeLogService";
import EppModal from "./EppModal";
import EppTabs from "./EppTabs";
import "../../pages/system/codeTable/eppCodeTable.css";

const OP_BADGE = { Insert: "bg-success", Update: "bg-info", Delete: "bg-danger" };
const nowrap = { whiteSpace: "nowrap" };

const COLUMNS = [
  { field: "on", header: "Changed On", style: { width: "165px", ...nowrap } },
  { field: "by", header: "Changed By", body: (r) => r.by || "-", style: { width: "170px" } },
  { field: "rowKey", header: "Record", body: (r) => r.rowKey.replaceAll("'", "") || "-", style: { width: "190px" } },
  { field: "column", header: "Column", body: (r) => r.column || "-", style: { width: "160px" } },
  { field: "oldValue", header: "Old Value", body: (r) => r.oldValue || <span className="text-muted">-</span> },
  { field: "newValue", header: "New Value", body: (r) => r.newValue || <span className="text-muted">-</span> },
  {
    field: "operation",
    header: "Operation",
    body: (r) => <Badge text={r.operation} className={OP_BADGE[r.operation] || "bg-secondary"} />,
    style: { width: "100px" },
  },
];

const ChangeLogModal = ({ screen, code, title, tab, onClose }) => {
  const [onlyRecord, setOnlyRecord] = useState(Boolean(code)); // this record | all records
  const [result, setResult] = useState({ key: null, tabs: [] });
  const [openTab, setOpenTab] = useState("");
  const wanted = onlyRecord ? code : "";
  const key = `${screen}/${tab}/${wanted}`;

  useEffect(() => {
    let active = true;
    getChangeLog(screen, wanted, tab)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the changes.");
        if (active) setResult({ key, tabs: res.data?.tabs || [] });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load change log", fallback: "Unable to load the changes." });
        setResult({ key, tabs: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, [screen, wanted, tab, key]);

  const loading = result.key !== key;
  const { tabs, failed } = result;
  const open = tabs.find((t) => t.table === openTab) || tabs[0];

  return (
    <EppModal title="Change Log" subtitle={onlyRecord ? title || code : "All records"} size="xl" onClose={onClose}>
      {code && (
        <div className="btn-group btn-group-sm mb-3" role="group" aria-label="Changes of">
          {[
            [true, "This Record"],
            [false, "All Records"],
          ].map(([value, label]) => (
            <button
              key={label}
              type="button"
              className={`btn ${onlyRecord === value ? "btn-primary" : "btn-outline-primary"}`}
              aria-pressed={onlyRecord === value}
              onClick={() => setOnlyRecord(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {loading ? (
        <SDLPageLoader />
      ) : failed ? (
        <p className="text-muted text-center my-3">Unable to load the changes.</p>
      ) : !tabs.length ? (
        <p className="text-muted text-center my-3">
          Changes to this page aren't logged yet. Set up its columns on System &gt; Masters &gt; Audit Log.
        </p>
      ) : (
        <EppTabs
          tabs={tabs.map((t) => ({ key: t.table, label: t.description, count: t.rows.length }))}
          active={open.table}
          onChange={setOpenTab}
        >
          <>
            <SDLDataTable
              key={`${open.table}/${key}`}
              data={open.rows}
              columns={COLUMNS}
              paginator={open.rows.length > 25}
              rows={25}
              tableStyle={{ minWidth: "1050px" }}
              emptyMessage="No changes found."
            />
            {open.limited && <p className="text-muted small mt-2 mb-0">Showing the latest 500 changes.</p>}
          </>
        </EppTabs>
      )}
    </EppModal>
  );
};

/*
 * The change log icon of a master page, first in its toolbar (before the picker / search): opens the
 * logged changes of the page's tables - one tab per table set up on System > Masters > Audit Log.
 *   screen  the page's menu name (common/getChangeLog.php, EPP_CHG_SCREENS)
 *   code    the open record's code (its changes first, "All Records" beside); none: every record
 *   title   the open record, for the popup's heading
 *   tab     the open table (Masters / Master Code)
 */
const EppChangeLogButton = ({ screen, code = "", title = "", tab = "", disabled = false }) => {
  const [show, setShow] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-outline-secondary epp-ct-view-btn"
        onClick={() => setShow(true)}
        disabled={disabled}
        title="Change log"
        aria-label="Change log"
      >
        <i className="ti ti-history" />
      </button>
      {show && (
        <ChangeLogModal
          screen={screen}
          code={String(code || "")}
          title={title}
          tab={tab}
          onClose={() => setShow(false)}
        />
      )}
    </>
  );
};

export default EppChangeLogButton;
