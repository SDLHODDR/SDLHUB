import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getBroadcastMessages,
  getBroadcastReaders,
  saveBroadcastMessage, deleteBroadcastMessage } from "../../../services/broadcastService";
import { confirmAction,
  notifyError,
  notifySuccess,
} from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLSelect from "../../../../../shared/components/form/SDLSelect";
import SDLReactMultiSelect from "../../../../../shared/components/form/SDLReactMultiSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLtextEditor from "../../../../../shared/components/editor/SDLtextEditor";
import { broadcastHtml, broadcastText } from "../../broadcast/broadcastHtml";
import { MasterModal } from "./MasterLayout";
import {
  byteLength,
  cutToBytes,
  fieldErrors,
  showDate,
  toDate,
  toYmd,
} from "./masterUtils";
import "../../broadcast/broadcast.css";
import "../../../assets/css/wideContentPages.css";

/*
 * Maintenance > Broadcast Messages: a message for every department or chosen departments.
 * Each employee it is for sees it as a popup in ePortal (BroadcastPopup), from the From date
 * to the end of the To date, until they click "OK, got it".
 */

const TITLE_MAX = 200;
const MESSAGE_MAX = 4000;
const today = () => toYmd(new Date());
const EMPTY = {
  id: "",
  title: "",
  message: "",
  msgType: "I",
  forAll: "Y",
  deptIds: [],
  showFrom: "",
  showTo: "",
  status: "A",
  showAgain: false,
};

const STATE_PILL = {
  LIVE: { cls: "is-live", text: "Showing now", icon: "ti-broadcast" },
  SCHEDULED: { cls: "is-scheduled", text: "Scheduled", icon: "ti-clock" },
  ENDED: { cls: "is-ended", text: "Ended", icon: "ti-calendar-off" },
  CLOSED: { cls: "is-closed", text: "Closed", icon: "ti-circle-x" },
};

/* Summary tiles above the list; a click filters the list. */
const TILES = [
  { key: "ALL", label: "All messages", icon: "ti-messages", tone: "neutral" },
  { key: "LIVE", label: "Showing now", icon: "ti-broadcast", tone: "live" },
  { key: "SCHEDULED", label: "Scheduled", icon: "ti-clock", tone: "scheduled" },
  { key: "DONE", label: "Ended / Closed", icon: "ti-archive", tone: "done" },
];
const inTile = (row, tile) =>
  tile === "ALL" ||
  (tile === "DONE"
    ? row.state === "ENDED" || row.state === "CLOSED"
    : row.state === tile);

const DAY_MS = 86400000;
const daysBetween = (fromYmd, toYmd2) =>
  Math.round((toDate(toYmd2) - toDate(fromYmd)) / DAY_MS);

/* "Today only", "2 days left", "Starts in 3 days" ... under the dates */
const whenNote = (r) => {
  const t = today();
  if (r.state === "LIVE") {
    const left = daysBetween(t, r.showTo);
    return left <= 0
      ? "Last day today"
      : `${left} day${left === 1 ? "" : "s"} left`;
  }
  if (r.state === "SCHEDULED") {
    const wait = daysBetween(t, r.showFrom);
    return wait === 1 ? "Starts tomorrow" : `Starts in ${wait} days`;
  }
  return "";
};

const MAX_CHIPS = 3;

/* Editor tools: formatting the backend keeps (no links: they are removed on save) */
const EDITOR_TOOLS = [
  "undo",
  "redo",
  "separator",
  "bold",
  "italic",
  "underline",
  "strikethrough",
  "separator",
  "fontSize",
  "separator",
  "numberedList",
  "bulletList",
  "separator",
  "clearFormatting",
];

export const BroadcastTypePill = ({ code, label }) => (
  <span className={`bc-type-pill bc-type-${code || "I"}`}>
    {label || "Information"}
  </span>
);

const BroadcastMessageMaster = () => {
  const [rows, setRows] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [types, setTypes] = useState([]);
  const [statuses, setStatuses] = useState([]); // EPT_MASTER_DATA BROADCAST_STATUS
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [tile, setTile] = useState("ALL");
  const [form, setForm] = useState(null);
  const [editingRow, setEditingRow] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [readers, setReaders] = useState(null); // { row, list, loading }
  const [deletingId, setDeletingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBroadcastMessages();
      const d = res?.status ? res.data || {} : {};
      setRows(Array.isArray(d.rows) ? d.rows : []);
      setDepartments(Array.isArray(d.departments) ? d.departments : []);
      setTypes(Array.isArray(d.types) ? d.types : []);
      setStatuses(Array.isArray(d.statuses) ? d.statuses : []);
    } catch (error) {
      notifyError(error?.message || "Unable to load the broadcast messages.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect
  }, [load]);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        TILES.map((t) => [t.key, rows.filter((r) => inTile(r, t.key)).length]),
      ),
    [rows],
  );

  const deptName = useMemo(
    () =>
      Object.fromEntries(departments.map((d) => [String(d.value), d.label])),
    [departments],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rows.filter((r) => inTile(r, tile));
    if (!q) return list;
    return list.filter((r) =>
      [
        r.title,
        broadcastText(r.message),
        r.typeLabel,
        r.forAll === "Y" ? "all departments" : r.deptNames,
        r.createdBy,
        showDate(r.showFrom),
        showDate(r.showTo),
      ].some((v) => (v || "").toLowerCase().includes(q)),
    );
  }, [rows, searchQuery, tile]);

  const openAdd = () => {
    setEditingRow(null);
    setForm({
      ...EMPTY,
      msgType: types[0]?.value || "I",
      showFrom: today(),
      showTo: today(),
    });
    setErrors({});
  };

  const openEdit = (row) => {
    setEditingRow(row);
    setForm({
      id: String(row.id),
      title: row.title || "",
      message: broadcastHtml(row.message || ""),
      msgType: row.msgType || "I",
      forAll: row.forAll === "N" ? "N" : "Y",
      deptIds: (row.deptIds || []).map(String),
      showFrom: row.showFrom || "",
      showTo: row.showTo || "",
      status: row.status === "C" ? "C" : "A",
      showAgain: false,
    });
    setErrors({});
  };

  // Only while nobody has read it; after that it is closed instead (keeps who read what)
  const remove = async (row) => {
    const ok = await confirmAction("Delete message?", `"${row.title}" will be deleted.`);
    if (!ok) return;
    setDeletingId(row.id);
    try {
      const res = await deleteBroadcastMessage(row.id);
      if (!res?.status) {
        notifyError(res?.message || "Unable to delete the message.");
        return;
      }
      notifySuccess(res.message);
      load();
    } catch (error) {
      notifyError(error?.message || "Unable to delete the message.");
    } finally {
      setDeletingId(null);
    }
  };

  const openReaders = async (row) => {
    setReaders({ row, list: [], loading: true });
    try {
      const res = await getBroadcastReaders(row.id);
      setReaders({
        row,
        list: res?.status && Array.isArray(res.data) ? res.data : [],
        loading: false,
      });
    } catch (error) {
      notifyError(error?.message || "Unable to load who has read it.");
      setReaders(null);
    }
  };

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  // The type list may have been closed in Maintenance > Masters: keep the message's own type selectable.
  const typeOptions = useMemo(() => {
    if (!form || types.some((t) => t.value === form.msgType)) return types;
    return [
      ...types,
      { value: form.msgType, label: editingRow?.typeLabel || form.msgType },
    ];
  }, [types, form, editingRow]);

  const statusOptions = useMemo(() => {
    if (!form || !form.status || statuses.some((o) => o.value === form.status)) return statuses;
    return [...statuses, { value: form.status, label: form.status === "C" ? "Closed" : "Active" }];
  }, [statuses, form]);

  const validate = () => {
    const e = {};
    if (!form.title.trim()) e.title = "Enter the title.";
    if (!broadcastText(form.message)) e.message = "Enter the message.";
    else if (byteLength(form.message) > MESSAGE_MAX)
      e.message =
        "Message is too long with its formatting. Shorten it or remove some formatting.";
    if (!form.msgType) e.msgType = "Select the message type.";
    if (!form.status) e.status = "Select the status.";
    if (form.forAll === "N" && !form.deptIds.length)
      e.deptIds = "Select at least one department.";
    if (!form.showFrom) e.showFrom = "Select the date to show it from.";
    if (!form.showTo) e.showTo = "Select the last date to show it.";
    else if (form.showFrom && form.showTo < form.showFrom)
      e.showTo = "Must be on or after the From date.";
    else if (form.status === "A" && form.showTo < today())
      e.showTo = "The last date is over: nobody would see it.";
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    try {
      const res = await saveBroadcastMessage({
        ...form,
        title: form.title.trim(),
        message: form.message,
        deptIds: form.forAll === "N" ? form.deptIds : [],
      });
      if (!res?.status) {
        notifyError(res?.message || "Unable to save the message.");
        return;
      }
      notifySuccess(res.message);
      setForm(null);
      load();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid();
      } else {
        notifyError(error?.message || "Unable to save the message.");
      }
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      field: "title",
      header: "Message",
      sortable: true,
      style: { width: "29%", maxWidth: 0 },
      body: (r) => (
        <div className={`bc-msg-cell bc-accent-${r.msgType || "I"}`}>
          <div className="d-flex align-items-center gap-2 mb-1">
            <BroadcastTypePill code={r.msgType} label={r.typeLabel} />
            <span className="bc-msg-title text-truncate" title={r.title}>
              {r.title}
            </span>
          </div>
          <div className="bc-preview" title={broadcastText(r.message)}>
            {broadcastText(r.message)}
          </div>
          <div className="bc-byline">
            <i className="ti ti-user" aria-hidden="true" /> {r.createdBy}
            {r.createdOn && <> · {r.createdOn}</>}
          </div>
        </div>
      ),
    },
    {
      header: "Sent To",
      style: { width: "21%", maxWidth: 0 },
      body: (r) => {
        if (r.forAll === "Y") {
          return (
            <span className="bc-chip is-all">
              <i className="ti ti-building" aria-hidden="true" /> All
              departments
            </span>
          );
        }
        const names = (r.deptIds || [])
          .map((id) => deptName[String(id)])
          .filter(Boolean);
        const shown = names.slice(0, MAX_CHIPS);
        return (
          <div className="bc-chips" title={names.join(", ")}>
            {shown.map((n) => (
              <span key={n} className="bc-chip">
                {n}
              </span>
            ))}
            {names.length > MAX_CHIPS && (
              <span className="bc-chip is-more">
                +{names.length - MAX_CHIPS} more
              </span>
            )}
          </div>
        );
      },
    },
    {
      field: "showFrom",
      header: "Shown",
      sortable: true,
      style: { width: "14%" },
      body: (r) => (
        <div>
          <div className="text-nowrap fw-medium">
            {showDate(r.showFrom)}
            {r.showTo !== r.showFrom && (
              <>
                <span className="text-muted mx-1">→</span>
                {showDate(r.showTo)}
              </>
            )}
          </div>
          {whenNote(r) && (
            <div className={`bc-when ${r.state === "LIVE" ? "is-live" : ""}`}>
              {whenNote(r)}
            </div>
          )}
        </div>
      ),
    },
    {
      field: "readCount",
      header: "Read",
      sortable: true,
      style: { width: "13%" },
      body: (r) => {
        const pct = r.targetCount
          ? Math.min(100, Math.round((r.readCount / r.targetCount) * 100))
          : 0;
        return (
          <button
            type="button"
            className="bc-read"
            onClick={() => openReaders(r)}
            title="See who has read it"
          >
            <span className="bc-read-nums">
              <strong>{r.readCount}</strong> / {r.targetCount}
              <span className="bc-read-pct">{pct}%</span>
            </span>
            <span className="bc-read-bar">
              <span style={{ width: `${pct}%` }} />
            </span>
          </button>
        );
      },
    },
    {
      field: "state",
      header: "Status",
      sortable: true,
      style: { width: "13%" },
      body: (r) => {
        const p = STATE_PILL[r.state] || STATE_PILL.CLOSED;
        return (
          <span className={`bc-state ${p.cls}`}>
            {r.state === "LIVE" ? (
              <span className="bc-live-dot" />
            ) : (
              <i className={`ti ${p.icon}`} aria-hidden="true" />
            )}
            {p.text}
          </span>
        );
      },
    },
    {
      header: "Action",
      style: { width: "10%" },
      body: (r) => (
        <SDLActionButtons
          row={r}
          align="start"
          actions={[
            { key: "edit", label: "Edit message", onClick: openEdit },
            {
              key: "delete",
              label: r.readCount > 0 ? "Already read: close it instead (Edit > Status)" : "Delete message",
              onClick: remove,
              disabled: (x) => x.readCount > 0,
              loading: (x) => deletingId === x.id,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>Broadcast Messages</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: "/eportal/dashboard" },
            { text: "Maintenance" },
            { text: "Broadcast Messages" },
          ]}
        />
      </div>

      <div className="bc-tiles">
        {TILES.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`bc-tile is-${t.tone} ${tile === t.key ? "is-active" : ""}`}
            onClick={() => setTile(t.key)}
            aria-pressed={tile === t.key}
          >
            <span className="bc-tile-icon">
              <i className={`ti ${t.icon}`} aria-hidden="true" />
            </span>
            <span>
              <span className="bc-tile-num">
                {loading ? "–" : counts[t.key] || 0}
              </span>
              <span className="bc-tile-label">{t.label}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          <div className="row g-2 mb-3 align-items-center">
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search title, message, department..."
              />
            </div>
            <div className="col text-muted small d-none d-md-flex align-items-center gap-1">
              <i className="ti ti-info-circle" aria-hidden="true" />
              Employees of the chosen departments see it as a popup in ePortal
              between the dates, until they click “OK, got it”.
            </div>
            <div className="col-auto ms-auto">
              <button
                type="button"
                className="btn btn-primary"
                onClick={openAdd}
              >
                <i className="ti ti-speakerphone me-1" aria-hidden="true" />
                New Message
              </button>
            </div>
          </div>

          <div className="company-policies-table bc-table">
            <SDLDataTable
              data={filtered}
              columns={columns}
              loading={loading}
              emptyMessage={
                loading ? (
                  " "
                ) : (
                  <div className="bc-empty">
                    <i className="ti ti-speakerphone" aria-hidden="true" />
                    <div className="fw-semibold">
                      {searchQuery || tile !== "ALL"
                        ? "No messages match."
                        : "No broadcast messages yet."}
                    </div>
                    {!searchQuery && tile === "ALL" && (
                      <div className="text-muted small">
                        Click “New Message” to send one to all or chosen
                        departments.
                      </div>
                    )}
                  </div>
                )
              }
              className="company-policies-grid"
              tableStyle={{ width: "100%", tableLayout: "fixed" }}
              removableSort
              paginator
              rows={10}
            />
          </div>
        </div>
      </div>

      {form && (
        <MasterModal
          title={form.id ? "Edit Broadcast Message" : "New Broadcast Message"}
          onClose={() => setForm(null)}
          onSave={save}
          saving={saving}
          isEditing={Boolean(form.id)}
          size="modal-lg"
        >
          <div className="row g-3">
            <div className="col-md-8">
              <label className="form-label" htmlFor="bc-title">
                Title <span className="text-danger">*</span>
              </label>
              <input
                id="bc-title"
                className={`form-control ${errors.title ? "is-invalid" : ""}`}
                value={form.title}
                onChange={(e) =>
                  setField("title", cutToBytes(e.target.value, TITLE_MAX))
                }
                disabled={saving}
                placeholder="e.g. Office closed on Saturday"
              />
              {errors.title && (
                <div className="invalid-feedback">{errors.title}</div>
              )}
            </div>
            <div className="col-md-4">
              <label className="form-label">
                Type <span className="text-danger">*</span>
              </label>
              <SDLSelect
                value={form.msgType}
                onChange={(e) => setField("msgType", e.target.value)}
                disabled={saving}
                className={errors.msgType ? "is-invalid" : ""}
              >
                {typeOptions.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </SDLSelect>
              {errors.msgType && (
                <div className="invalid-feedback d-block">{errors.msgType}</div>
              )}
            </div>
            <div className="col-12">
              <label className="form-label">
                Message <span className="text-danger">*</span>
              </label>
              <div
                className={`bc-editor ${errors.message ? "is-invalid" : ""}`}
              >
                <SDLtextEditor
                  key={form.id || "new"}
                  value={form.message}
                  onChange={(e) => setField("message", e.target.value)}
                  disabled={saving}
                  placeholder="Write the message. Use the toolbar for bold, lists and text size."
                  toolbarConfig={EDITOR_TOOLS}
                  containerProps={{ style: { minHeight: "170px" } }}
                />
              </div>
              <div className="d-flex">
                {errors.message && (
                  <div className="invalid-feedback d-block">
                    {errors.message}
                  </div>
                )}
                <small
                  className={`ms-auto ${byteLength(form.message) > MESSAGE_MAX ? "text-danger" : "text-muted"}`}
                >
                  {byteLength(form.message)} / {MESSAGE_MAX} with formatting
                </small>
              </div>
            </div>
            <div className="col-12">
              <label className="form-label d-block">
                Send To <span className="text-danger">*</span>
              </label>
              <div className="d-flex gap-4 mb-2">
                <label className="form-check mb-0">
                  <input
                    type="radio"
                    className="form-check-input"
                    name="bc-for-all"
                    checked={form.forAll === "Y"}
                    onChange={() => setField("forAll", "Y")}
                    disabled={saving}
                  />
                  <span className="form-check-label">All departments</span>
                </label>
                <label className="form-check mb-0">
                  <input
                    type="radio"
                    className="form-check-input"
                    name="bc-for-all"
                    checked={form.forAll === "N"}
                    onChange={() => setField("forAll", "N")}
                    disabled={saving}
                  />
                  <span className="form-check-label">Selected departments</span>
                </label>
              </div>
              {form.forAll === "N" && (
                <>
                  <div className={errors.deptIds ? "is-invalid" : ""}>
                    <SDLReactMultiSelect
                      value={form.deptIds}
                      options={departments}
                      onChange={(v) => setField("deptIds", v.map(String))}
                      placeholder="Select departments"
                      hasError={Boolean(errors.deptIds)}
                      isDisabled={saving}
                    />
                  </div>
                  {errors.deptIds && (
                    <div className="invalid-feedback d-block">
                      {errors.deptIds}
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="col-md-4">
              <label className="form-label">
                Show From <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                value={toDate(form.showFrom)}
                onChange={(d) => setField("showFrom", toYmd(d))}
                allowAllDates
                showHolidays={false}
                disabled={saving}
                inputClassName={errors.showFrom ? "is-invalid p-invalid" : ""}
              />
              {errors.showFrom && (
                <div className="invalid-feedback d-block">
                  {errors.showFrom}
                </div>
              )}
            </div>
            <div className="col-md-4">
              <label className="form-label">
                Show To <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                value={toDate(form.showTo)}
                onChange={(d) => setField("showTo", toYmd(d))}
                allowAllDates
                showHolidays={false}
                disabled={saving}
                inputClassName={errors.showTo ? "is-invalid p-invalid" : ""}
              />
              {errors.showTo && (
                <div className="invalid-feedback d-block">{errors.showTo}</div>
              )}
            </div>
            <div className="col-md-4">
              <label className="form-label">
                Status <span className="text-danger">*</span>
              </label>
              <SDLSelect
                value={form.status}
                onChange={(e) => setField("status", e.target.value)}
                disabled={saving}
                className={errors.status ? "is-invalid" : ""}
              >
                {statusOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </SDLSelect>
              {errors.status && <div className="invalid-feedback d-block">{errors.status}</div>}
            </div>
            {form.id && editingRow?.readCount > 0 && (
              <div className="col-12">
                <label className="form-check mb-0">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    checked={form.showAgain}
                    onChange={(e) => setField("showAgain", e.target.checked)}
                    disabled={saving}
                  />
                  <span className="form-check-label">
                    Show it again to the {editingRow.readCount} employee
                    {editingRow.readCount === 1 ? "" : "s"} who already read it
                    (for a correction they must see)
                  </span>
                </label>
              </div>
            )}
          </div>
        </MasterModal>
      )}

      {readers && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          role="dialog"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div
            className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg"
            role="document"
          >
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-bold text-truncate">
                  Read by – {readers.row.title}
                </h5>
                <button
                  type="button"
                  className="btn-close custom-btn-close p-0"
                  onClick={() => setReaders(null)}
                  aria-label="Close"
                >
                  <i className="ti ti-x" />
                </button>
              </div>
              <div className="modal-body">
                <p className="text-muted small mb-2">
                  {readers.row.readCount} of {readers.row.targetCount} employee
                  {readers.row.targetCount === 1 ? "" : "s"} it is for have
                  clicked “OK, got it”.
                </p>
                <div className="bc-readers">
                  <SDLDataTable
                    data={readers.list}
                    className="bc-readers-grid"
                    tableStyle={{ width: "100%", tableLayout: "fixed" }}
                    loading={readers.loading}
                    emptyMessage={
                      readers.loading ? " " : "Nobody has read it yet."
                    }
                    removableSort
                    paginator
                    rows={10}
                    columns={[
                      {
                        field: "empCode",
                        header: "Code",
                        sortable: true,
                        style: { width: "13%" },
                      },
                      {
                        field: "name",
                        header: "Name",
                        sortable: true,
                        style: { width: "30%", maxWidth: 0 },
                        body: (r) => (
                          <div className="text-truncate" title={r.name}>
                            {r.name}
                          </div>
                        ),
                      },
                      {
                        field: "dept",
                        header: "Department",
                        sortable: true,
                        style: { width: "27%", maxWidth: 0 },
                        body: (r) => (
                          <div className="text-truncate" title={r.dept}>
                            {r.dept || "-"}
                          </div>
                        ),
                      },
                      {
                        field: "readOn",
                        header: "Read On",
                        style: { width: "30%" },
                        body: (r) => (
                          <span className="text-nowrap">{r.readOn}</span>
                        ),
                      },
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default BroadcastMessageMaster;
