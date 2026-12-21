import { useCallback, useEffect, useMemo, useState } from "react";
import { deleteBirthdayGreeting, getBirthdayGreetings, saveBirthdayGreeting } from "../../../services/birthdayGreetingService";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLSelect from "../../../../../shared/components/form/SDLSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLtextEditor from "../../../../../shared/components/editor/SDLtextEditor";
import { MasterModal } from "./MasterLayout";
import { byteLength, cutToBytes, fieldErrors, showDate, toDate, toYmd } from "./masterUtils";
import { broadcastText } from "../../broadcast/broadcastHtml";
import { BirthdayGreetingCard } from "../../birthday/BirthdayGreetingPopup";
import "../../broadcast/broadcast.css";
import "../../../assets/css/wideContentPages.css";

/*
 * Maintenance > Birthday Greetings: the "Happy Birthday" popup an employee sees on their
 * birthday when they open ePortal. One greeting per period (e.g. one per year); {first_name}
 * and {name} become the employee's name. No greeting for a day -> the built-in default.
 */

const TITLE_MAX = 200;
const MESSAGE_MAX = 4000;
const SIGN_MAX = 100;
const SAMPLE = { first: "Asha", full: "Asha Kulkarni" }; // preview only

const today = () => toYmd(new Date());
const EMPTY = {
  id: "",
  title: "Happy Birthday, {first_name}!",
  message: "",
  signedBy: "",
  showFrom: "",
  showTo: "",
  status: "A",
};

const EDITOR_TOOLS = [
  "undo", "redo", "separator",
  "bold", "italic", "underline", "separator",
  "fontSize", "separator",
  "numberedList", "bulletList", "separator",
  "clearFormatting",
];

const STATE_PILL = {
  LIVE: { cls: "is-live", text: "In use", icon: "ti-cake" },
  SCHEDULED: { cls: "is-scheduled", text: "Scheduled", icon: "ti-clock" },
  ENDED: { cls: "is-ended", text: "Ended", icon: "ti-calendar-off" },
  CLOSED: { cls: "is-closed", text: "Closed", icon: "ti-circle-x" },
};

/* {first_name} / {name} -> sample names, for the preview */
const personalise = (text, html) => {
  const esc = (v) => (html ? v.replace(/&/g, "&amp;").replace(/</g, "&lt;") : v);
  return String(text || "")
    .replaceAll("{first_name}", esc(SAMPLE.first))
    .replaceAll("{name}", esc(SAMPLE.full));
};

/* The year the default dates cover: this year, or next year once today's is set */
const yearRange = (year) => ({ showFrom: `${year}-01-01`, showTo: `${year}-12-31` });

const BirthdayGreetingMaster = () => {
  const [rows, setRows] = useState([]);
  const [todayInfo, setTodayInfo] = useState({ inUse: null, people: [] });
  const [fallback, setFallback] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(null);
  const [showPeople, setShowPeople] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBirthdayGreetings();
      const d = res?.status ? res.data || {} : {};
      setRows(Array.isArray(d.rows) ? d.rows : []);
      setTodayInfo({ inUse: d.today?.inUse || null, people: Array.isArray(d.today?.people) ? d.today.people : [] });
      setFallback(d.default || null);
    } catch (error) {
      notifyError(error?.message || "Unable to load the birthday greetings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect
  }, [load]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.title, broadcastText(r.message), r.signedBy, r.createdBy, showDate(r.showFrom), showDate(r.showTo)].some((v) =>
        (v || "").toLowerCase().includes(q),
      ),
    );
  }, [rows, searchQuery]);

  const seenToday = todayInfo.people.filter((p) => p.seenOn).length;

  const openAdd = () => {
    // Suggest the first year not yet covered by an active greeting
    const year = new Date().getFullYear();
    const covered = (y) => rows.some((r) => r.status === "A" && r.showFrom <= `${y}-12-31` && r.showTo >= `${y}-01-01`);
    setForm({ ...EMPTY, ...yearRange(covered(year) ? year + 1 : year) });
    setErrors({});
  };

  const openEdit = (row) => {
    setForm({
      id: String(row.id),
      title: row.title || "",
      message: row.message || "",
      signedBy: row.signedBy || "",
      showFrom: row.showFrom || "",
      showTo: row.showTo || "",
      status: row.status === "C" ? "C" : "A",
    });
    setErrors({});
  };

  // Only while nobody has thanked on it; after that it is closed instead (keeps who saw what)
  const remove = async (row) => {
    const ok = await confirmAction("Delete greeting?", `"${row.title}" will be deleted.`, {
      note: "Birthdays it covers will get the default greeting unless another one covers them.",
    });
    if (!ok) return;
    setDeletingId(row.id);
    try {
      const res = await deleteBirthdayGreeting(row.id);
      if (!res?.status) {
        notifyError(res?.message || "Unable to delete the greeting.");
        return;
      }
      notifySuccess(res.message);
      load();
    } catch (error) {
      notifyError(error?.message || "Unable to delete the greeting.");
    } finally {
      setDeletingId(null);
    }
  };

  const openPreview = (g) =>
    setPreview({
      title: personalise(g.title, false),
      message: personalise(g.message, true),
      signedBy: g.signedBy,
      wishCount: 0,
    });

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const validate = () => {
    const e = {};
    if (!form.title.trim()) e.title = "Enter the title.";
    if (!broadcastText(form.message)) e.message = "Enter the message.";
    else if (byteLength(form.message) > MESSAGE_MAX)
      e.message = "Message is too long with its formatting. Shorten it or remove some formatting.";
    if (!form.showFrom) e.showFrom = "Select the first date it is used.";
    if (!form.showTo) e.showTo = "Select the last date it is used.";
    else if (form.showFrom && form.showTo < form.showFrom) e.showTo = "Must be on or after the From date.";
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
      const res = await saveBirthdayGreeting({ ...form, title: form.title.trim(), signedBy: form.signedBy.trim() });
      if (!res?.status) {
        notifyError(res?.message || "Unable to save the greeting.");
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
        notifyError(error?.message || "Unable to save the greeting.");
      }
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      field: "title",
      header: "Greeting",
      sortable: true,
      style: { width: "40%", maxWidth: 0 },
      body: (r) => (
        <div className="bc-msg-cell bc-accent-A">
          <div className="bc-msg-title text-truncate mb-1" title={r.title}>
            <i className="ti ti-cake me-1 text-warning" aria-hidden="true" />
            {r.title}
          </div>
          <div className="bc-preview" title={broadcastText(r.message)}>
            {broadcastText(r.message)}
          </div>
          <div className="bc-byline">
            {r.signedBy && <>Signed “{r.signedBy}” · </>}
            <i className="ti ti-user" aria-hidden="true" /> {r.createdBy}
            {r.createdOn && <> · {r.createdOn}</>}
          </div>
        </div>
      ),
    },
    {
      field: "showFrom",
      header: "Used For Birthdays",
      sortable: true,
      style: { width: "20%" },
      body: (r) => (
        <span className="text-nowrap fw-medium">
          {showDate(r.showFrom)}
          <span className="text-muted mx-1">→</span>
          {showDate(r.showTo)}
        </span>
      ),
    },
    {
      field: "seenCount",
      header: "Thanked",
      sortable: true,
      style: { width: "11%" },
      body: (r) => (
        <span title="Employees who clicked “Thank you!” on this greeting">
          <strong>{r.seenCount}</strong> <span className="text-muted small">employee{r.seenCount === 1 ? "" : "s"}</span>
        </span>
      ),
    },
    {
      field: "state",
      header: "Status",
      sortable: true,
      style: { width: "15%" },
      body: (r) => {
        const p = STATE_PILL[r.state] || STATE_PILL.CLOSED;
        return (
          <span className={`bc-state ${p.cls}`}>
            {r.state === "LIVE" ? <span className="bc-live-dot" /> : <i className={`ti ${p.icon}`} aria-hidden="true" />}
            {p.text}
          </span>
        );
      },
    },
    {
      header: "Action",
      style: { width: "14%" },
      body: (r) => (
        <SDLActionButtons
          row={r}
          align="start"
          actions={[
            { key: "preview", label: "Preview", icon: "ti ti-eye", onClick: openPreview },
            { key: "edit", label: "Edit greeting", onClick: openEdit },
            {
              key: "delete",
              label: r.seenCount > 0 ? "Already thanked on: close it instead (Edit > Status)" : "Delete greeting",
              onClick: remove,
              disabled: (x) => x.seenCount > 0,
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
          <h4>Birthday Greetings</h4>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: "/eportal/dashboard" }, { text: "Maintenance" }, { text: "Birthday Greetings" }]} />
      </div>

      <div className="bc-tiles bdg-tiles">
        <button type="button" className="bc-tile is-live" onClick={() => setShowPeople(true)} title="See today's birthdays">
          <span className="bc-tile-icon">
            <i className="ti ti-cake" aria-hidden="true" />
          </span>
          <span>
            <span className="bc-tile-num">{loading ? "–" : todayInfo.people.length}</span>
            <span className="bc-tile-label">Birthdays today</span>
          </span>
        </button>
        <button type="button" className="bc-tile is-scheduled" onClick={() => setShowPeople(true)} title="See who has thanked">
          <span className="bc-tile-icon">
            <i className="ti ti-mood-happy" aria-hidden="true" />
          </span>
          <span>
            <span className="bc-tile-num">
              {loading ? "–" : seenToday}
              {!loading && <small className="text-muted fs-6"> / {todayInfo.people.length}</small>}
            </span>
            <span className="bc-tile-label">Thanked today</span>
          </span>
        </button>
        <div className={`bc-tile bdg-inuse ${!loading && !todayInfo.inUse ? "is-warn" : "is-neutral"}`}>
          <span className="bc-tile-icon">
            <i className={`ti ${!loading && !todayInfo.inUse ? "ti-alert-triangle" : "ti-message-heart"}`} aria-hidden="true" />
          </span>
          <span style={{ minWidth: 0 }}>
            <span className="bc-tile-label">Greeting shown today</span>
            {loading ? (
              <span className="bdg-inuse-title">–</span>
            ) : todayInfo.inUse ? (
              <span className="bdg-inuse-title text-truncate" title={todayInfo.inUse.title}>
                {todayInfo.inUse.title}
              </span>
            ) : (
              <span className="bdg-inuse-title">
                Default greeting (none set for today){" "}
                {fallback && (
                  <button type="button" className="btn btn-link p-0 align-baseline small" onClick={() => openPreview(fallback)}>
                    Preview
                  </button>
                )}
              </span>
            )}
          </span>
        </div>
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          <div className="row g-2 mb-3 align-items-center">
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search greetings..." />
            </div>
            <div className="col text-muted small d-none d-md-flex align-items-center gap-1">
              <i className="ti ti-info-circle" aria-hidden="true" />
              On their birthday each employee sees the greeting for that day when they open ePortal, until they click
              “Thank you!”.
            </div>
            <div className="col-auto ms-auto">
              <button type="button" className="btn btn-primary" onClick={openAdd}>
                <i className="ti ti-cake me-1" aria-hidden="true" />
                New Greeting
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
                    <i className="ti ti-cake" aria-hidden="true" />
                    <div className="fw-semibold">{searchQuery ? "No greetings match." : "No birthday greeting set yet."}</div>
                    {!searchQuery && (
                      <div className="text-muted small">Until you add one, employees see the default greeting.</div>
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
          title={form.id ? "Edit Birthday Greeting" : "New Birthday Greeting"}
          onClose={() => setForm(null)}
          onSave={save}
          saving={saving}
          isEditing={Boolean(form.id)}
          size="modal-lg"
        >
          <div className="row g-3">
            <div className="col-12">
              <div className="bdg-hint">
                <i className="ti ti-sparkles" aria-hidden="true" />
                <span>
                  Write <code>{"{first_name}"}</code> or <code>{"{name}"}</code> and each employee sees their own name, e.g.
                  “Happy Birthday, {SAMPLE.first}!”.
                </span>
              </div>
            </div>
            <div className="col-12">
              <label className="form-label" htmlFor="bdg-title-input">
                Title <span className="text-danger">*</span>
              </label>
              <input
                id="bdg-title-input"
                className={`form-control ${errors.title ? "is-invalid" : ""}`}
                value={form.title}
                onChange={(e) => setField("title", cutToBytes(e.target.value, TITLE_MAX))}
                disabled={saving}
                placeholder="e.g. Happy Birthday, {first_name}!"
              />
              {errors.title && <div className="invalid-feedback">{errors.title}</div>}
            </div>
            <div className="col-12">
              <label className="form-label">
                Message <span className="text-danger">*</span>
              </label>
              <div className={`bc-editor ${errors.message ? "is-invalid" : ""}`}>
                <SDLtextEditor
                  key={form.id || "new"}
                  value={form.message}
                  onChange={(e) => setField("message", e.target.value)}
                  disabled={saving}
                  placeholder="e.g. Wishing you a wonderful year ahead, {first_name}!"
                  toolbarConfig={EDITOR_TOOLS}
                  containerProps={{ style: { minHeight: "150px" } }}
                />
              </div>
              <div className="d-flex">
                {errors.message && <div className="invalid-feedback d-block">{errors.message}</div>}
                <small className={`ms-auto ${byteLength(form.message) > MESSAGE_MAX ? "text-danger" : "text-muted"}`}>
                  {byteLength(form.message)} / {MESSAGE_MAX} with formatting
                </small>
              </div>
            </div>
            <div className="col-12">
              <label className="form-label" htmlFor="bdg-sign">
                Signed By
              </label>
              <input
                id="bdg-sign"
                className={`form-control ${errors.signedBy ? "is-invalid" : ""}`}
                value={form.signedBy}
                onChange={(e) => setField("signedBy", cutToBytes(e.target.value, SIGN_MAX))}
                disabled={saving}
                placeholder="e.g. Team SDL (optional)"
              />
              {errors.signedBy && <div className="invalid-feedback">{errors.signedBy}</div>}
            </div>
            <div className="col-md-4">
              <label className="form-label">
                Used From <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                value={toDate(form.showFrom)}
                onChange={(d) => setField("showFrom", toYmd(d))}
                allowAllDates
                showHolidays={false}
                disabled={saving}
                inputClassName={errors.showFrom ? "is-invalid p-invalid" : ""}
              />
              {errors.showFrom && <div className="invalid-feedback d-block">{errors.showFrom}</div>}
            </div>
            <div className="col-md-4">
              <label className="form-label">
                Used To <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                value={toDate(form.showTo)}
                onChange={(d) => setField("showTo", toYmd(d))}
                allowAllDates
                showHolidays={false}
                disabled={saving}
                inputClassName={errors.showTo ? "is-invalid p-invalid" : ""}
              />
              {errors.showTo && <div className="invalid-feedback d-block">{errors.showTo}</div>}
            </div>
            <div className="col-md-4">
              <label className="form-label">
                Status <span className="text-danger">*</span>
              </label>
              <SDLSelect value={form.status} onChange={(e) => setField("status", e.target.value)} disabled={saving}>
                <option value="A">Active</option>
                <option value="C">Closed</option>
              </SDLSelect>
            </div>
            <div className="col-12">
              <button
                type="button"
                className="btn btn-outline-primary btn-sm"
                onClick={() => openPreview(form)}
                disabled={saving || !form.title.trim() || !broadcastText(form.message)}
              >
                <i className="ti ti-eye me-1" aria-hidden="true" />
                Preview as the employee sees it
              </button>
              {form.showFrom && form.showTo && form.showTo < today() && form.status === "A" && (
                <span className="text-muted small ms-2">These dates are over: it will not be shown.</span>
              )}
            </div>
          </div>
        </MasterModal>
      )}

      {showPeople && (
        <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg" role="document">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">
                  <i className="ti ti-cake me-1 text-warning" aria-hidden="true" />
                  Birthdays Today
                </h5>
                <button type="button" className="btn-close custom-btn-close p-0" onClick={() => setShowPeople(false)} aria-label="Close">
                  <i className="ti ti-x" />
                </button>
              </div>
              <div className="modal-body">
                <p className="text-muted small mb-2">
                  {seenToday} of {todayInfo.people.length} have clicked “Thank you!” on their greeting.
                </p>
                <div className="bc-readers">
                  <SDLDataTable
                    data={todayInfo.people}
                    className="bc-readers-grid"
                    tableStyle={{ width: "100%", tableLayout: "fixed" }}
                    emptyMessage="No birthdays today."
                    removableSort
                    paginator
                    rows={10}
                    columns={[
                      { field: "empCode", header: "Code", sortable: true, style: { width: "13%" } },
                      {
                        field: "name",
                        header: "Name",
                        sortable: true,
                        style: { width: "32%", maxWidth: 0 },
                        body: (p) => (
                          <div className="text-truncate" title={p.name}>
                            {p.name}
                          </div>
                        ),
                      },
                      {
                        field: "dept",
                        header: "Department",
                        sortable: true,
                        style: { width: "30%", maxWidth: 0 },
                        body: (p) => (
                          <div className="text-truncate" title={p.dept}>
                            {p.dept || "-"}
                          </div>
                        ),
                      },
                      {
                        field: "seenOn",
                        header: "Thanked",
                        style: { width: "25%" },
                        body: (p) =>
                          p.seenOn ? (
                            <span className="bc-state is-live">
                              <i className="ti ti-check" aria-hidden="true" /> at {p.seenOn}
                            </span>
                          ) : (
                            <span className="text-muted small">Not yet</span>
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

      {preview && <BirthdayGreetingCard greeting={preview} preview onThanks={() => setPreview(null)} onClose={() => setPreview(null)} />}
    </>
  );
};

export default BirthdayGreetingMaster;
