import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLInput from "../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLTimeSelect from "../../../../shared/components/form/SDLTimeSelect";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { isoToDate, toISODate } from "../../../../shared/utils/formatUtils";
import { getReptScheduler, getReptSchedulers, saveReptScheduler } from "../../services/eppReptSchedulerService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import "../../components/common/eppPickerLayout.css";
import "./eppReptScheduler.css";

const FIELDS = [
  "label", "site", "status", "type", "mailType", "nextDate", "nextTime", "url", "fileName",
  "mailFrom", "mailFromName", "recipients", "cc", "subject", "body", "bodyUrl",
];
const EMPTY = Object.fromEntries(FIELDS.map((f) => [f, ""]));

/** Form values from a loaded schedule (lists one address per line), or empty for a new one. */
const formFrom = (schedule) => {
  if (!schedule) return { ...EMPTY };
  const values = Object.fromEntries(FIELDS.map((f) => [f, schedule[f] ?? ""]));
  values.recipients = values.recipients.split(",").map((m) => m.trim()).filter(Boolean).join("\n");
  values.cc = values.cc.split(",").map((m) => m.trim()).filter(Boolean).join("\n");
  return values;
};

const REQUIRED = {
  label: "Please enter the report label.",
  site: "Please select the site.",
  status: "Please select the status.",
  type: "Please select how often it runs.",
  mailType: "Please select the mail type.",
  nextDate: "Please select the next run date.",
  nextTime: "Please select the time.",
  url: "Please enter the report URL.",
  mailFrom: "Please enter the sender mail ID.",
  mailFromName: "Please enter the sender name.",
  recipients: "Please enter the recipients.",
  subject: "Please enter the mail subject.",
  body: "Please enter the mail body.",
};

/*
 * EPP > System > Masters > Report Scheduler (old rept_scheduler.php).
 * Reports the mail job runs and mails on a schedule. Pick a schedule from the dropdown at
 * the top right to change it, or Add New. The next run is a date and time; after each run
 * the job moves it on by a day, a week or a month. The page opens empty, with nothing
 * selected.
 */
const EppReptScheduler = ({ entry }) => {
  const [options, setOptions] = useState(null); // {list, sites, types, mailTypes, statuses, sizes}
  const [selected, setSelected] = useState(""); // schedule id; "" = new
  // The open schedule: {key: id, data}; loading until key matches.
  const [result, setResult] = useState({ key: null, data: null });
  const [form, setForm] = useState({ key: "", values: { ...EMPTY } });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  /* ---------- schedules and options ---------- */
  useEffect(() => {
    let active = true;
    getReptSchedulers()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the schedules.");
        if (active) setOptions(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load report schedules", fallback: "Unable to load the schedules." });
        setOptions({ list: [], sites: [], types: [], mailTypes: [], statuses: [], sizes: {} });
      });
    return () => {
      active = false;
    };
  }, []);

  /* ---------- the open schedule ---------- */
  const loadedKey = result.key;
  useEffect(() => {
    if (!selected || loadedKey === selected) return undefined;
    let active = true;
    getReptScheduler(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the schedule.");
        if (!active) return;
        setResult({ key: selected, data: res.data });
        setForm({ key: selected, values: formFrom(res.data) });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load report schedule", fallback: "Unable to load the schedule." });
        setSelected("");
      });
    return () => {
      active = false;
    };
  }, [selected, loadedKey]);

  const loading = Boolean(selected) && result.key !== selected;
  const schedule = selected && !loading ? result.data : null;
  const values = form.key === selected ? form.values : formFrom(schedule);
  const sizes = options?.sizes || {};

  const listOptions = useMemo(
    () => (options?.list || []).map((s) => ({
        value: s.id,
        label: `${s.label} (${s.site})${s.status === "A" ? "" : " - inactive"}`,
      })),
    [options],
  );

  /* ---------- actions ---------- */
  const open = (id) => {
    if (saving) return;
    setErrors({});
    // Back to the schedule already loaded (no fetch then): fill the form from it.
    setForm({ key: id, values: id && id === result.key ? formFrom(result.data) : { ...EMPTY } });
    setSelected(id);
  };

  const setField = (field, value) => {
    setForm({ key: selected, values: { ...values, [field]: value } });
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleSave = async () => {
    if (saving || loading) return;
    const next = Object.fromEntries(
      Object.entries(REQUIRED).map(([field, message]) => [field, String(values[field]).trim() ? "" : message]),
    );
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setSaving(true);
    try {
      const res = await saveReptScheduler({ ...values, id: selected });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      const saved = res.data.schedule;
      setOptions((prev) => ({ ...prev, list: res.data.list }));
      setResult({ key: saved.id, data: saved });
      setForm({ key: saved.id, values: formFrom(saved) });
      setSelected(saved.id);
      notifySuccess(res.message || "Saved successfully.");
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save report schedule", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setErrors({});
    setForm({ key: selected, values: formFrom(schedule) });
  };

  /* ---------- view ---------- */
  const pageTitle = entry?.screen.name || "Report Scheduler";
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  if (options === null) return <SDLPageLoader />;

  const input = (field, label, props = {}) => (
    <SDLInput
      id={`epp-rs-${field}`}
      label={label}
      required={Boolean(REQUIRED[field])}
      value={values[field]}
      onChange={(event) => setField(field, event.target.value)}
      maxLength={props.maxLength}
      error={errors[field]}
      disabled={saving || loading}
      autoComplete="off"
      {...props}
    />
  );

  const select = (field, label, list, placeholder = "Please Select") => (
    <>
      <label className="form-label">
        {label}
        {REQUIRED[field] && <span className="text-danger ms-1">*</span>}
      </label>
      <SDLReactSelect
        value={values[field]}
        options={list}
        onChange={(next) => setField(field, next || "")}
        placeholder={placeholder}
        isDisabled={saving || loading}
        hasError={Boolean(errors[field])}
      />
      {errors[field] && <div className="invalid-feedback d-block">{errors[field]}</div>}
    </>
  );

  const textarea = (field, label, { rows = 3, hint, mono = false } = {}) => (
    <>
      <label className="form-label" htmlFor={`epp-rs-${field}`}>
        {label}
        {REQUIRED[field] && <span className="text-danger ms-1">*</span>}
      </label>
      <textarea
        id={`epp-rs-${field}`}
        className={`form-control epp-rs-textarea${mono ? " epp-rs-mono" : ""}${errors[field] ? " is-invalid" : ""}`}
        rows={rows}
        value={values[field]}
        onChange={(event) => setField(field, event.target.value)}
        disabled={saving || loading}
      />
      {hint && <div className="epp-rs-hint">{hint}</div>}
      {errors[field] && <div className="invalid-feedback d-block">{errors[field]}</div>}
    </>
  );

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
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {selected ? schedule?.label || "Schedule" : "New Schedule"}
              {schedule && (
                <Badge
                  text={schedule.status === "A" ? "Active" : "Inactive"}
                  className={`${schedule.status === "A" ? "bg-success" : "bg-secondary"} ms-2`}
                />
              )}
            </h5>
            <div className="epp-mst-actions epp-rs-actions">
              <EppChangeLogButton screen="edit_rept_scheduler" code={selected} title={schedule?.label} />
              <div className="epp-rs-picker">
                <SDLReactSelect
                  value={selected}
                  options={listOptions}
                  onChange={(next) => next && next !== selected && open(next)}
                  placeholder={`Schedules (${listOptions.length})`}
                  isClearable={false}
                  isDisabled={saving}
                />
              </div>
              <EppAddButton onClick={() => open("")} disabled={saving || !selected} />
            </div>
          </div>

          {schedule && (
            <div className="epp-rs-runs">
              <span>
                <i className="ti ti-player-play" /> Started <b>{schedule.startRun || "-"}</b>
              </span>
              <span>
                <i className="ti ti-history" /> Last run <b>{schedule.lastRun || "-"}</b>
              </span>
              <span>
                <i className="ti ti-clock" /> Next run <b>{schedule.nextRun || "-"}</b>
              </span>
              {schedule.fileUrl && (
                <span title={schedule.fileUrl}>
                  <i className="ti ti-folder" /> Saved to a folder, not mailed
                </span>
              )}
            </div>
          )}

          {loading && <SDLPageLoader />}

          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              handleSave();
            }}
            className={loading ? "d-none" : ""}
          >
            <h6 className="epp-rs-section">Schedule</h6>
            <div className="row g-3">
              <div className="col-lg-6">{input("label", "Report Label", { maxLength: sizes.REPT_LABEL })}</div>
              <div className="col-lg-3 col-md-6">{select("site", "Site", options.sites)}</div>
              <div className="col-lg-3 col-md-6">{select("status", "Status", options.statuses)}</div>

              <div className="col-lg-3 col-md-6">{select("type", "Runs", options.types)}</div>
              <div className="col-lg-3 col-md-6">
                <label className="form-label">
                  Next Run Date<span className="text-danger ms-1">*</span>
                </label>
                <SDLCalendar
                  value={isoToDate(values.nextDate)}
                  onChange={(date) => setField("nextDate", date ? toISODate(date) : "")}
                  minDate={today}
                  allowAllDates
                  showHolidays={false}
                  disabled={saving || loading}
                  inputClassName={errors.nextDate ? "is-invalid" : ""}
                />
                {errors.nextDate && <div className="invalid-feedback d-block">{errors.nextDate}</div>}
              </div>
              <div className="col-lg-3 col-md-6">
                <label className="form-label">
                  Time<span className="text-danger ms-1">*</span>
                </label>
                <SDLTimeSelect
                  id="epp-rs-time"
                  value={values.nextTime}
                  onChange={(event) => setField("nextTime", event.target.value)}
                  disabled={saving || loading}
                  hasError={Boolean(errors.nextTime)}
                />
                {errors.nextTime && <div className="invalid-feedback d-block">{errors.nextTime}</div>}
              </div>
              <div className="col-lg-3 col-md-6">{select("mailType", "Mail Type", options.mailTypes)}</div>
            </div>

            <h6 className="epp-rs-section">Report</h6>
            <div className="row g-3">
              <div className="col-12">
                {input("url", "Report URL", { maxLength: sizes.REPT_URL, className: "epp-rs-mono" })}
              </div>
              <div className="col-lg-6">
                {input("fileName", "PDF File Name", { maxLength: sizes.ZULIP_TOPIC })}
                <div className="epp-rs-hint">The attached PDF is named after it, with the date and time.</div>
              </div>
              <div className="col-lg-6">
                {input("bodyUrl", "Body Content URL", { maxLength: sizes.MAIL_BODY_URL, className: "epp-rs-mono" })}
                <div className="epp-rs-hint">Optional: this page's output is added to the mail body.</div>
              </div>
            </div>

            <h6 className="epp-rs-section">Mail</h6>
            <div className="row g-3">
              <div className="col-lg-6">{input("mailFrom", "Mail ID From", { maxLength: sizes.MAIL_FROM, type: "email" })}</div>
              <div className="col-lg-6">{input("mailFromName", "Mail From Name", { maxLength: sizes.MAIL_FROM_NAME })}</div>
              <div className="col-lg-6">
                {textarea("recipients", "Mail Recipients", { hint: "One mail ID per line (or separated by commas)." })}
              </div>
              <div className="col-lg-6">{textarea("cc", "Mail CC", { hint: "Optional. One mail ID per line." })}</div>
              <div className="col-12">{input("subject", "Mail Subject", { maxLength: sizes.MAIL_SUB })}</div>
              <div className="col-12">
                {textarea("body", "Mail Body", { rows: 4, hint: "HTML can be used." })}
                {sizes.MAIL_BODY && (
                  <div className="epp-rs-hint text-end">{sizes.MAIL_BODY - values.body.length} characters left</div>
                )}
              </div>
            </div>

            <div className="d-flex justify-content-center gap-2 mt-4">
              <SaveButton type="submit" onClick={undefined} isSubmitting={saving} disabled={loading} />
              <CancelButton onClick={handleCancel} disabled={saving || loading} />
            </div>
          </form>
        </div>
      </div>
    </>
  );
};

export default EppReptScheduler;
