import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { formatDashDate, toISODate } from "../../../../shared/utils/formatUtils";
import {
  closeFileLabelDet,
  fileLabelAction,
  getFileLabelOfDet,
  getFileLabels,
  saveFileLabel,
  saveFileLabelDet,
} from "../../services/eppFileLabelService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppTabs from "../../components/common/EppTabs";
import EppModal from "../../components/common/EppModal";
import EppTaskApproval from "../tasks/EppTaskApproval";
import VendorGrid from "../vendor/common/VendorGrid";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppFileBin.css";

const NAME_MAX = 50;
const REMARKS_MAX = 100;
const DET_BADGE = {
  N: "bg-secondary",
  T: "bg-warning",
  O: "bg-info",
  C: "bg-success",
  E: "bg-light text-dark",
  X: "bg-danger",
};

/* Field messages of a 400 reply (error.data.errors). */
const fieldErrors = (error) => {
  const errs = error?.data?.errors;
  return errs && typeof errs === "object" ? errs : null;
};

/* res.data when the call worked, else throws with the server's message. */
const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/*
 * Associate files of one file (row expansion): number, type, dates, remarks, status and, for
 * closed files, who / which file they went to. Actions: Send for Authorize and Delete (New),
 * Close (Open).
 */
const DetTable = ({ file, closedTab, readOnly, busy, onSend, onDelete, onClose, highlight }) => {
  const columns = [
    { field: "fileNo", header: "Associate File No", style: { width: "150px" } },
    { field: "type", header: "File Type", style: { width: "100px" } },
    { header: "Open Date", body: (d) => formatDashDate(d.openDate), style: { width: "120px" } },
    { header: "Close Date", body: (d) => formatDashDate(d.closeDate), style: { width: "120px" } },
    { header: "Retention Date", body: (d) => formatDashDate(d.retDate), style: { width: "130px" } },
    { field: "remarks", header: "Remarks", body: (d) => d.remarks || <span className="text-muted">-</span> },
    ...(closedTab
      ? [{ header: "Transferred To", body: (d) => d.transferTo || <span className="text-muted">-</span> }]
      : []),
    {
      header: "Status",
      body: (d) => <Badge text={d.statusText} className={DET_BADGE[d.status] || "bg-secondary"} />,
      style: { width: "150px" },
    },
    ...(readOnly
      ? []
      : [
          {
            header: "Action",
            style: { width: "250px" },
            body: (d) => (
              <div className="d-flex gap-2 flex-wrap">
                {d.canSend && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-warning"
                    disabled={busy}
                    onClick={() => onSend(file, d)}
                  >
                    Send for Authorize
                  </button>
                )}
                {d.canDelete && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    disabled={busy}
                    onClick={() => onDelete(file, d)}
                  >
                    Delete
                  </button>
                )}
                {d.canClose && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-info"
                    disabled={busy}
                    onClick={() => onClose(file, d)}
                  >
                    Close
                  </button>
                )}
              </div>
            ),
          },
        ]),
  ];
  return (
    <div className="epp-flb-dets">
      <SDLDataTable
        data={file.dets}
        columns={columns}
        dataKey="id"
        paginator={false}
        rowClassName={(d) => (highlight && d.id === highlight ? "epp-flb-highlight" : "")}
        emptyMessage="No associate files yet."
      />
    </div>
  );
};

/*
 * EPP > Admin > File Label (old file_label.php). Choose the site and department: their files are
 * listed (Open / Closed). Add a file by its name (the next file number is given); add an associate
 * file (type, open date) and Send for Authorize; once authorized it is Open and can be closed
 * (close / retention date, remarks). A file with all associate files closed can be closed.
 * Opened from the "file_label" task (`task`): the task's file, read-only, with Authorize / Reject.
 */
const EppFileLabel = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getFileLabel response | { failed }
  const [pick, setPick] = useState({ site: "", dept: "" });
  const [form, setForm] = useState({ id: "", name: "" });
  const [formErrors, setFormErrors] = useState({});
  const [tab, setTab] = useState("open");
  const [collapsed, setCollapsed] = useState({}); // file id -> true when its associate files are hidden
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { kind: "new" | "close", file, det?, values, errors }
  const seq = useRef(0);

  const fetchFiles = (site, dept) => (taskMode ? getFileLabelOfDet(task.tranCode) : getFileLabels(site, dept));

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    fetchFiles("", "")
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the files.");
        setData(loaded);
        setPick({ site: loaded.site, dept: loaded.dept });
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "File Label", fallback: "Unable to load the files." });
        setData({ failed: true, sites: [], depts: [], types: [], files: [] });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const load = async (site = "", dept = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await fetchFiles(site, dept), "Unable to load the files.");
      if (mine !== seq.current) return;
      setData(res);
      setPick({ site: res.site, dept: res.dept });
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "File Label", fallback: "Unable to load the files." });
      setData((prev) => prev || { failed: true, sites: [], depts: [], types: [], files: [] });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const reload = () => load(pick.site, pick.dept);

  const choose = (name, value) => {
    const next = { ...pick, [name]: value || "" };
    setPick(next);
    setForm({ id: "", name: "" });
    setFormErrors({});
    if (next.site && next.dept) load(next.site, next.dept);
  };

  /* ---------- file: add / rename ---------- */
  const saveFile = async () => {
    const name = form.name.trim();
    const next = {};
    if (!name) next.name = "Please enter the file name.";
    else if (name.length > NAME_MAX) next.name = `File name can be at most ${NAME_MAX} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveFileLabel({ id: form.id, site: pick.site, dept: pick.dept, name });
      ok(res, "Unable to save the file.");
      notifySuccess(res.message);
      setForm({ id: "", name: "" });
      setTab("open");
      reload();
    } catch (error) {
      const fe = fieldErrors(error);
      if (fe) setFormErrors(fe);
      else handleError(error, { context: "Save file", fallback: "Unable to save the file." });
    } finally {
      setSaving(false);
    }
  };

  /* ---------- confirm + run an action, then reload ---------- */
  const run = async (title, text, action, id, confirmClass) => {
    const yes = await confirmAction(title, text, confirmClass ? { confirmButtonClass: confirmClass } : {});
    if (!yes) return;
    setBusy(true);
    try {
      const res = await fileLabelAction(action, id);
      ok(res, "Unable to save.");
      notifySuccess(res.message);
      reload();
    } catch (error) {
      handleError(error, { context: "File Label", fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  /* ---------- popups: new associate file / close associate file ---------- */
  const openNew = (file) =>
    setPopup({ kind: "new", file, values: { type: "", openDate: toISODate(new Date()) }, errors: {} });
  const openClose = (file, det) =>
    setPopup({ kind: "close", file, det, values: { closeDate: "", retDate: "", remarks: "" }, errors: {} });
  const setPopupField = (name, value) =>
    setPopup((p) => ({ ...p, values: { ...p.values, [name]: value }, errors: { ...p.errors, [name]: "" } }));

  const savePopup = async () => {
    const { kind, file, det, values } = popup;
    const next = {};
    if (kind === "new") {
      if (!values.type) next.type = "Please select the file type.";
      if (!values.openDate) next.openDate = "Please enter the open date.";
      else if (file.lastClose && values.openDate <= file.lastClose)
        next.openDate = `The open date must be after the previous close date (${formatDashDate(file.lastClose)}).`;
    } else {
      if (!values.closeDate) next.closeDate = "Please enter the close date.";
      else if (values.closeDate < det.openDate)
        next.closeDate = `The close date can't be before the open date (${formatDashDate(det.openDate)}).`;
      if (values.retDate && values.closeDate && values.retDate < values.closeDate)
        next.retDate = "The retention date can't be before the close date.";
      if (values.remarks.length > REMARKS_MAX) next.remarks = `Remarks can be at most ${REMARKS_MAX} characters.`;
    }
    if (Object.keys(next).length) {
      setPopup((p) => ({ ...p, errors: next }));
      return;
    }
    if (kind === "close") {
      const yes = await confirmAction("Close associate file?", `${det.fileNo} - ${file.name}`);
      if (!yes) return;
    }
    setBusy(true);
    try {
      const res =
        kind === "new"
          ? await saveFileLabelDet({ fileId: file.id, ...values })
          : await closeFileLabelDet({ id: det.id, ...values });
      ok(res, "Unable to save.");
      notifySuccess(res.message);
      setPopup(null);
      setCollapsed((c) => ({ ...c, [file.id]: false }));
      reload();
    } catch (error) {
      const fe = fieldErrors(error);
      if (fe) setPopup((p) => p && { ...p, errors: fe });
      else handleError(error, { context: "File Label", fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "File Label"}` : entry?.screen.name || "File Label";
  if (data === null) return <SDLPageLoader />;

  const readOnly = taskMode || !data.canEdit || data.failed;
  const files = data.files || [];
  const openFiles = files.filter((f) => f.status !== "C");
  const closedFiles = files.filter((f) => f.status === "C");
  const shown = taskMode ? files : tab === "closed" ? closedFiles : openFiles;
  const expandedRows = Object.fromEntries(shown.filter((f) => !collapsed[f.id]).map((f) => [f.id, true]));
  const ready = Boolean(pick.site && pick.dept);

  const columns = [
    { expander: (f) => f.dets.length > 0, style: { width: "3rem" } },
    { field: "fileNo", header: "File No", style: { width: "90px" }, className: "fw-semibold" },
    { field: "name", header: "File Name", className: "fw-semibold" },
    { field: "deptName", header: "Department", body: (f) => f.deptName || f.dept, style: { width: "18%" } },
    { header: "Associate Files", body: (f) => f.dets.length, style: { width: "130px" }, className: "text-center" },
    ...(taskMode
      ? []
      : [
          {
            header: "Action",
            style: { width: "280px" },
            body: (f) =>
              f.status === "C" ? (
                <Badge text="Closed" className="bg-success" />
              ) : readOnly ? null : (
                <div className="d-flex gap-2 flex-wrap">
                  {f.canNew && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary"
                      disabled={busy}
                      onClick={() => openNew(f)}
                    >
                      New File
                    </button>
                  )}
                  {f.canEdit && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary"
                      disabled={busy}
                      onClick={() => {
                        setForm({ id: f.id, name: f.name });
                        setFormErrors({});
                      }}
                    >
                      Edit
                    </button>
                  )}
                  {f.canDelete && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      disabled={busy}
                      onClick={() => run("Delete file?", `File ${f.fileNo} - ${f.name}`, "deleteFile", f.id)}
                    >
                      Delete
                    </button>
                  )}
                  {f.canClose && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-success"
                      disabled={busy}
                      onClick={() =>
                        run(
                          "Close file?",
                          `File ${f.fileNo} - ${f.name}. It can't be reopened.`,
                          "closeFile",
                          f.id,
                          "dreampos-btn-primary",
                        )
                      }
                    >
                      Close
                    </button>
                  )}
                </div>
              ),
          },
        ]),
  ];

  const editing = files.find((f) => f.id === form.id);

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "File Label" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Admin" },
                  { text: entry?.menu.name || "Transaction" },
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
            reload();
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {taskMode ? "File Details" : "File Label"}
              {!taskMode && ready && <span className="epp-mst-count">{files.length}</span>}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                {[
                  ["site", "site", data.sites],
                  ["dept", "department", data.depts],
                ].map(([name, text, options]) => (
                  <div className="epp-vnd-picker" key={name}>
                    <SDLReactSelect
                      value={pick[name]}
                      options={options}
                      onChange={(next) => choose(name, next)}
                      placeholder={`Select ${text} (${options.length})`}
                      isClearable={false}
                      isDisabled={data.failed || loading}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add a file (empty form) or rename the one being edited. */}
          {!readOnly && (
            <form
              className="epp-vnd-inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                saveFile();
              }}
            >
              {editing && (
                <div className="epp-vnd-note mb-2">
                  <i className="ti ti-pencil" />
                  <span>
                    Editing file <b>{editing.fileNo}</b>
                  </span>
                </div>
              )}
              <VendorGrid
                fields={[["name", "File Name", "text", null, true, "col-lg-6 col-md-8"]]}
                values={form}
                setField={(name, value) => {
                  setForm((p) => ({ ...p, [name]: value }));
                  setFormErrors((p) => ({ ...p, [name]: "" }));
                }}
                errors={formErrors}
                disabled={saving || !ready}
                sizes={{ name: NAME_MAX }}
                idPrefix="epp-flb"
              />
              <div className="epp-vnd-form-actions">
                <SaveButton onClick={saveFile} isSubmitting={saving} disabled={!ready}>
                  {form.id ? "Update" : "Save"}
                </SaveButton>
                <CancelButton
                  onClick={() => {
                    setForm({ id: "", name: "" });
                    setFormErrors({});
                  }}
                  disabled={saving}
                />
              </div>
            </form>
          )}

          {!taskMode && (
            <div className="epp-tabs-row">
              <EppTabs
                tabs={[
                  { key: "open", label: "Open", count: ready ? openFiles.length : undefined },
                  { key: "closed", label: "Closed", count: ready ? closedFiles.length : undefined },
                ]}
                active={tab}
                onChange={setTab}
              />
            </div>
          )}

          {loading ? (
            <SDLPageLoader />
          ) : (
            <SDLDataTable
              data={shown}
              columns={columns}
              dataKey="id"
              rows={25}
              expandedRows={expandedRows}
              onRowToggle={(e) => {
                const open = e.data || {};
                setCollapsed((c) => {
                  const next = { ...c };
                  shown.forEach((f) => {
                    next[f.id] = !open[f.id];
                  });
                  return next;
                });
              }}
              rowExpansionTemplate={(f) => (
                <DetTable
                  file={f}
                  closedTab={tab === "closed" || f.status === "C"}
                  readOnly={readOnly}
                  busy={busy}
                  highlight={taskMode ? String(task.tranCode) : ""}
                  onSend={(file, d) =>
                    run(
                      "Send for authorization?",
                      `Associate file ${d.fileNo} - ${file.name}`,
                      "sendDet",
                      d.id,
                      "dreampos-btn-primary",
                    )
                  }
                  onDelete={(file, d) => run("Delete associate file?", `${d.fileNo} - ${file.name}`, "deleteDet", d.id)}
                  onClose={openClose}
                />
              )}
              className="epp-flb-dt"
              emptyMessage={
                !ready && !taskMode
                  ? "Select the site and department to see their files."
                  : tab === "closed"
                    ? "No closed files."
                    : "No open files. Add one above."
              }
            />
          )}
        </div>
      </div>

      {popup && (
        <EppModal
          title={popup.kind === "new" ? "New Associate File" : "Close Associate File"}
          subtitle={`File ${popup.file.fileNo} - ${popup.file.name}`}
          busy={busy}
          onClose={() => setPopup(null)}
          onSubmit={savePopup}
          footer={
            <>
              <SaveButton onClick={savePopup} isSubmitting={busy}>
                {popup.kind === "new" ? "Save" : "Close File"}
              </SaveButton>
              <CancelButton onClick={() => setPopup(null)} disabled={busy} />
            </>
          }
        >
          <div className="epp-flb-info">
            <span>
              Associate File No{" "}
              <b>{popup.kind === "new" ? `${popup.file.fileNo}/${popup.file.nextSeq}` : popup.det.fileNo}</b>
            </span>
            {popup.kind === "close" && (
              <span>
                Open Date <b>{formatDashDate(popup.det.openDate)}</b>
              </span>
            )}
          </div>
          <VendorGrid
            fields={
              popup.kind === "new"
                ? [
                    ["type", "File Type", "select", data.types, true, "col-md-6"],
                    ["openDate", "Open Date", "date", null, true, "col-md-6"],
                  ]
                : [
                    ["closeDate", "Close Date", "date", null, true, "col-md-6"],
                    ["retDate", "Retention Date", "date", null, false, "col-md-6"],
                    ["remarks", "Remarks", "textarea", null, false, "col-12"],
                  ]
            }
            values={popup.values}
            setField={setPopupField}
            errors={popup.errors}
            disabled={busy}
            sizes={{ remarks: REMARKS_MAX }}
            idPrefix="epp-flb-pop"
          />
        </EppModal>
      )}
    </>
  );
};

export default EppFileLabel;
