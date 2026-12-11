import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppAddButton from "../../../components/common/EppAddButton";
import EppTabs from "../../../components/common/EppTabs";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorAuditModal from "./VendorAuditModal";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "./vendorMaster.css";

const VENDOR_NEW = "__new__";
const STATUS = {
  A: ["Active", "bg-success"],
  T: ["Pending Authorization", "bg-warning"],
  N: ["Inactive", "bg-secondary"],
};

/*
 * The frame of a Vendor Master page (Customer, Supplier, ...): the record picker and Add New,
 * the tabs on their own row, the record's code / status bar and notes, then the open tab.
 * Opens on an empty new-record form (users who may change records). Every save sends the
 * record for authorization; a pending record can still be changed.
 *
 * Opened from a task (`task`, by EppTaskOpen): the task's record, read-only, with Authorize /
 * Reject on top; onTaskChange(task) gets the task after a decision.
 *
 *   noun         "Customer" (titles, messages)
 *   loadSetup    () => promise { canEdit, [listKey]: [{code, label}], options, sizes }
 *   loadRecord   code => promise record { code, status, currency, changedOn, changedBy, openTask, basic, ... }
 *   listKey      setup key of the picker list ("customers")
 *   nameField    basic field shown with the code ("CUST_NAME")
 *   tabs         [[key, label, icon, record list counted on the tab]] (the first is the basic tab;
 *                one tab = a single form, no tab row)
 *   newNote      text shown above an empty new-record form
 *   renderTab    ({ tab, record, isNew, setup, readOnly, onChanged(record, list), onCancel }) => content
 *                (onCancel: close the record, back to the empty form / picker, as the old Cancel)
 *   hideAdd      no Add New button (the empty form's Save adds; Cancel goes back to it)
 *   records      optional table view: { title, load: () => promise [{code, changedOn, changedBy, ...}],
 *                columns: setup => record columns }. Adds the navy toggle beside the picker (every record in a
 *                table, Update opens one) and the table below an open record; no Add New.
 *   auditKind    optional: customer | supplier | ... - a history icon beside the picker opens "Last Update"
 *                (the open record's logged changes, as the old page's list icon)
 */
const VendorMasterPage = ({
  entry,
  task,
  onTaskChange,
  noun,
  loadSetup,
  loadRecord,
  listKey,
  nameField,
  tabs,
  newNote,
  renderTab,
  hideAdd = false,
  records = null,
  auditKind = null,
}) => {
  const taskMode = Boolean(task);
  const lower = noun.toLowerCase();
  const firstTab = tabs[0][0];
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState(taskMode ? task.tranCode : "");
  const [result, setResult] = useState({ key: null, data: null }); // the loaded record
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState(firstTab);
  const [view, setView] = useState("form"); // form | table (with `records`)
  const [rows, setRows] = useState({ data: [], loaded: false }); // every record, for the table
  const [showAudit, setShowAudit] = useState(false); // the "Last Update" popup

  useEffect(() => {
    let active = true;
    loadSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || `Unable to load the ${lower} page.`);
        if (!active) return;
        setSetup(res.data);
        // Opens on an empty new-record form (view-only users pick one instead).
        if (!taskMode && res.data?.canEdit) setSelected((prev) => prev || VENDOR_NEW);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: `Load ${lower} page`, fallback: `Unable to load the ${lower} page.` });
        setSetup({ canEdit: false, [listKey]: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, [taskMode, loadSetup, listKey, lower]);

  const requestKey = selected && selected !== VENDOR_NEW ? `${selected}/${reload}` : null;
  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    loadRecord(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || `Unable to load the ${lower}.`);
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: `Load ${lower}`, fallback: `Unable to load the ${lower}.` });
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [requestKey, selected, loadRecord, lower]);

  // Every record: loaded for the table view, or the table below an open record (again after a save).
  const recordsLoad = records?.load;
  const rowsNeeded =
    Boolean(recordsLoad) &&
    !taskMode &&
    setup !== null &&
    !setup.failed &&
    !rows.loaded &&
    (view === "table" || (selected && selected !== VENDOR_NEW));
  useEffect(() => {
    if (!rowsNeeded) return undefined;
    let active = true;
    recordsLoad()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || `Unable to load the ${lower} records.`);
        if (active) setRows({ data: res.data || [], loaded: true });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: `Load ${lower} records`, fallback: `Unable to load the ${lower} records.` });
        setRows({ data: [], loaded: true });
      });
    return () => {
      active = false;
    };
  }, [rowsNeeded, recordsLoad, lower]);

  const pickerOptions = useMemo(
    () => (setup?.[listKey] || []).map((c) => ({ value: c.code, label: c.label })),
    [setup, listKey],
  );

  const handleCancel = () => {
    setSelected(setup?.canEdit ? VENDOR_NEW : "");
    setTab(firstTab);
  };

  const open = (code) => {
    setSelected(code);
    setTab(firstTab);
    setView("form");
  };

  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (view === "table") handleCancel();
    setView(view === "table" ? "form" : "table");
  };

  // A save returned the reloaded record (and, after the basic tab, the picker list).
  const handleChanged = (record, list) => {
    if (list) setSetup((prev) => ({ ...prev, [listKey]: list }));
    setRows((prev) => ({ ...prev, loaded: false }));
    setSelected(record.code);
    setResult({ key: `${record.code}/${reload}`, data: record });
  };

  const pageTitle = entry?.screen.name || noun;
  if (setup === null) return <SDLPageLoader />;

  const isNew = selected === VENDOR_NEW;
  const loading = Boolean(requestKey) && result.key !== requestKey;
  const record = !isNew && !loading ? result.data : null;
  const awaiting = Boolean(record?.openTask);
  const readOnly = taskMode || !setup.canEdit;
  const status = STATUS[record?.status] || [record?.status || "-", "bg-secondary"];
  const name = record?.basic?.[nameField];
  const tableOn = Boolean(records) && !taskMode;
  const showTable = tableOn && view === "table";
  const recordsTable = tableOn && (
    <EppRecordsTable
      rows={rows.data}
      columns={records.columns(setup)}
      loading={!rows.loaded}
      openCode={view === "form" && !isNew ? selected : null}
      onOpen={open}
    />
  );

  // The record's bar, notes and open tab (inside the tabs' frame when there are several tabs).
  const pageBody = (
    <>
      {loading && <SDLPageLoader />}

      {!selected && <div className="text-center text-muted py-5">Select a {lower} to view it.</div>}

      {selected && !isNew && !loading && !record && (
        <div className="text-center text-muted py-5">Unable to load this {lower}.</div>
      )}

      {record && (
        <div className="epp-vnd-head">
          <span className="epp-vnd-code">
            {record.code}
            {name && <> - {name}</>}
          </span>
          <Badge text={status[0]} className={status[1]} />
          {record.currency && (
            <span>
              Currency <b>{record.currency}</b>
            </span>
          )}
          {record.changedOn && (
            <span>
              <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
              {record.changedBy && (
                <>
                  {" "}
                  by <b>{record.changedBy}</b>
                </>
              )}
            </span>
          )}
        </div>
      )}

      {record && !taskMode && awaiting && (
        <div className="epp-vnd-note">
          <i className="ti ti-clock" />
          <span>
            This {lower} is awaiting authorization. You can still change it; further changes go into the same request.
          </span>
        </div>
      )}
      {record && !taskMode && !awaiting && record.status === "T" && (
        <div className="epp-vnd-note">
          <i className="ti ti-alert-triangle" />
          <span>
            This {lower} isn't authorized (the last change was rejected). Correct it and save to send it again.
          </span>
        </div>
      )}
      {isNew && newNote && (
        <div className="epp-vnd-note">
          <i className="ti ti-info-circle" />
          <span>{newNote}</span>
        </div>
      )}

      {(isNew || record) &&
        renderTab({ tab, record, isNew, setup, readOnly, onChanged: handleChanged, onCancel: handleCancel })}
    </>
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{taskMode ? `Authorize ${pageTitle}` : pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || noun }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "System" },
                  { text: entry?.menu.name || "Vendor Master" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            setReload((v) => v + 1);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {showTable ? (
                `All ${records.title} (${rows.loaded ? rows.data.length : pickerOptions.length})`
              ) : (
                <>
                  {isNew ? `New ${noun}` : record || taskMode ? `${noun} Details` : `${noun}s`}
                  {!isNew && !record && !taskMode && <span className="epp-mst-count">{pickerOptions.length}</span>}
                </>
              )}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-vnd-picker">
                  <SDLReactSelect
                    value={isNew ? "" : selected}
                    options={pickerOptions}
                    onChange={(next) => next && (next !== selected || showTable) && open(next)}
                    placeholder={`Select ${lower} (${pickerOptions.length})`}
                    isClearable={false}
                    isDisabled={setup.failed}
                  />
                </div>
                {auditKind && (
                  <button
                    type="button"
                    className="btn btn-outline-secondary epp-ct-view-btn"
                    onClick={() => setShowAudit(true)}
                    disabled={!record || showTable}
                    title={record ? "Last update (logged changes)" : `Select a ${lower} to see its changes`}
                    aria-label="Last update"
                  >
                    <i className="ti ti-history" />
                  </button>
                )}
                {tableOn && <EppViewToggle view={view} onToggle={toggleView} disabled={setup.failed} />}
                {setup.canEdit && !hideAdd && !tableOn && (
                  <EppAddButton onClick={() => open(VENDOR_NEW)} disabled={setup.failed || isNew} />
                )}
              </div>
            )}
          </div>

          {showTable && !setup.failed && recordsTable}

          {!showTable &&
            ((isNew || record) && tabs.length > 1 ? (
              <EppTabs
                tabs={tabs.map(([key, label, , countKey]) => ({
                  key,
                  label,
                  count: countKey && record ? record[countKey].length : undefined,
                  disabled: !record && key !== firstTab,
                }))}
                active={tab}
                onChange={setTab}
              >
                {pageBody}
              </EppTabs>
            ) : (
              pageBody
            ))}

          {tableOn && !showTable && record && (
            <>
              <EppRecordsTitle>
                All {records.title} ({rows.loaded ? rows.data.length : pickerOptions.length})
              </EppRecordsTitle>
              {recordsTable}
            </>
          )}
        </div>
      </div>

      {showAudit && record && (
        <VendorAuditModal
          kind={auditKind}
          code={record.code}
          title={`${record.code}${record.basic?.[nameField] ? ` - ${record.basic[nameField]}` : ""}`}
          onClose={() => setShowAudit(false)}
        />
      )}
    </>
  );
};

export default VendorMasterPage;
