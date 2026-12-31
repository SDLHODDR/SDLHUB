import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ModalPortal from "../../../shared/components/ModalPortal";
import SDLReactSelect from "../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../shared/components/buttons/CancelButton";
import EportalPageLoader from "../components/loader/EportalPageLoader";
import SDLTabsComponent from "../../hrms/components/tabs/SDLTabsComponent";
import { handleError, apiError } from "../../../shared/services/errorHandler";
import {
  notifySuccess,
  confirmAction,
} from "../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../shared/utils/focusFirstInvalid";
import {
  getHelpdeskTicket,
  helpdeskTicketAction,
  getHelpdeskDocument,
} from "../services/helpdeskService";
import {
  FilePicker,
  FilePreview,
  PriorityTag,
  Stars,
  StatusBadge,
} from "../components/my-activities/helpdesk/helpdeskParts";
import "../assets/css/helpdesk.css";

/*
 * One step the employee can take. remarks: "required" | "optional" | false;
 * files: attachments allowed; label of the box; button text.
 */
const STEPS = {
  comment: {
    tab: "Reply",
    icon: "ti-message",
    remarks: "required",
    files: true,
    label: "Reply",
    button: "Send Reply",
  },
  note: {
    tab: "Internal Note",
    icon: "ti-lock",
    remarks: "required",
    files: true,
    label: "Note (only the helpdesk sees it)",
    button: "Add Note",
  },
  assign: {
    tab: "Assign",
    icon: "ti-user-share",
    remarks: "optional",
    label: "Instructions (optional)",
    button: "Assign",
  },
  start: {
    tab: "Start Work",
    icon: "ti-player-play",
    remarks: "optional",
    label: "Remarks (optional)",
    button: "Start Work",
  },
  wait: {
    tab: "Ask Raiser",
    icon: "ti-help-circle",
    remarks: "required",
    files: true,
    label: "What do you need from the raiser?",
    button: "Ask Raiser",
  },
  resolve: {
    tab: "Resolve",
    icon: "ti-circle-check",
    remarks: "required",
    files: true,
    label: "Resolution (what was done)",
    button: "Mark Resolved",
  },
  transfer: {
    tab: "Transfer",
    icon: "ti-arrows-exchange",
    remarks: "required",
    label: "Reason for the transfer",
    button: "Transfer",
  },
  priority: {
    tab: "Priority",
    icon: "ti-flag",
    remarks: "optional",
    label: "Reason (optional)",
    button: "Change Priority",
  },
  confirm: {
    tab: "Confirm & Rate",
    icon: "ti-star",
    remarks: false,
    label: "",
    button: "Confirm & Close",
  },
  reopen: {
    tab: "Reopen",
    icon: "ti-refresh",
    remarks: "required",
    files: true,
    label: "What is still not working?",
    button: "Reopen",
  },
  cancel: {
    tab: "Cancel Ticket",
    icon: "ti-ban",
    remarks: "required",
    label: "Why are you cancelling it?",
    button: "Cancel Ticket",
  },
};
const STEP_ORDER = [
  "comment",
  "confirm",
  "reopen",
  "assign",
  "start",
  "wait",
  "resolve",
  "note",
  "transfer",
  "priority",
  "cancel",
];

/* Which step to show first. */
const defaultStep = (actions, ticket, roles) => {
  const has = (a) => actions.includes(a);
  if (roles?.raiser && has("confirm")) return "confirm";
  if (has("assign") && ticket.status === "N") return "assign";
  if (has("start") && roles?.assignee) return "start";
  return has("comment") ? "comment" : actions[0] || "";
};

/* Log rows shown as a line in the middle instead of a message. */
const EVENT_ICONS = {
  RAISE: "ti-ticket",
  ASSIGN: "ti-user-share",
  START: "ti-player-play",
  TRANSFER: "ti-arrows-exchange",
  PRIORITY: "ti-flag",
  CONFIRM: "ti-star",
  AUTOCLOSE: "ti-clock-check",
};
const EVENT_TEXT = {
  RAISE: "raised the ticket",
  START: "started working on it",
  AUTOCLOSE:
    "Closed automatically: the raiser did not answer after it was resolved",
};
const MESSAGE_TAG = {
  WAIT: "Needs information",
  RESOLVE: "Resolution",
  REOPEN: "Reopened",
  CANCEL: "Cancelled",
};

/* One line of the details panel. */
const Fact = ({ icon, label, children }) => (
  <div className="hd-side-row">
    <div className="hd-side-lbl">
      <i className={`ti ${icon}`} aria-hidden="true" />
      {label}
    </div>
    <div className="hd-side-val">{children || "-"}</div>
  </div>
);

/* Initials in a coloured circle (the colour follows the name). */
const AVATAR_COLORS = [
  "#ff9f43",
  "#2563eb",
  "#059669",
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#ca8a04",
];
const Avatar = ({ name, small }) => {
  const clean = String(name || "?").trim();
  const initials =
    clean
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";
  const color =
    AVATAR_COLORS[
      [...clean].reduce((a, ch) => a + ch.charCodeAt(0), 0) %
        AVATAR_COLORS.length
    ];
  return (
    <span
      className={`hd-avatar${small ? " is-small" : ""}`}
      style={{ "--hd-c": color }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
};

/* A person with their avatar. */
const Person = ({ name, sub }) =>
  name ? (
    <span className="hd-person">
      <Avatar name={name} small />
      <span>
        {name}
        {sub && <span className="hd-sub d-block">{sub}</span>}
      </span>
    </span>
  ) : (
    <span className="text-muted fw-normal">Not yet</span>
  );

/* Saved files of a ticket step: a click shows the file in the preview popup (FilePreview). */
const Files = ({ docs }) => {
  const [preview, setPreview] = useState(null); // { name, url, type }
  const [opening, setOpening] = useState(null); // doc id being fetched

  const open = async (d) => {
    setOpening(d.id);
    try {
      const file = await getHelpdeskDocument(d.id);
      setPreview({ name: d.name, ...file });
    } catch (e) {
      handleError(e, {
        context: "Open helpdesk file",
        fallback: "Unable to open the file.",
      });
    } finally {
      setOpening(null);
    }
  };
  const close = useCallback(() => {
    setPreview((p) => {
      if (p) URL.revokeObjectURL(p.url);
      return null;
    });
  }, []);

  if (!docs.length) return null;
  return (
    <div className="hd-files">
      {docs.map((d) => (
        <button
          key={d.id}
          type="button"
          className="hd-file"
          title={`View ${d.name}${d.internal ? " (internal)" : ""}`}
          onClick={() => open(d)}
          disabled={opening === d.id}
        >
          <i
            className={`ti ${opening === d.id ? "ti-loader-2" : d.internal ? "ti-lock" : "ti-paperclip"}`}
            aria-hidden="true"
          />
          <span>{d.name}</span>
        </button>
      ))}
      {preview && <FilePreview file={preview} onClose={close} />}
    </div>
  );
};

const EMPTY_STEP = {
  remarks: "",
  assignTo: "",
  assignPriority: "", // "" = keep the ticket's priority
  deskId: "",
  priority: "",
  rating: 0,
  feedback: "",
};

/*
 * The ticket popup: facts, description, conversation, files and the steps the employee may take.
 *   ticketId   ept_hd_ticket.id
 *   onChanged  called after a step was saved (to reload the list)
 */
const HelpdeskTicketModal = ({ ticketId, onClose, onChanged }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState("");
  const [form, setForm] = useState(EMPTY_STEP);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // The parent passes a new function on every render: keep the latest without reloading.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      try {
        const res = await getHelpdeskTicket(ticketId, { signal });
        if (!res?.status) throw apiError(res, "Unable to load the ticket.");
        setData(res.data);
        setStep(
          defaultStep(res.data.actions || [], res.data.ticket, res.data.roles),
        );
        setForm(EMPTY_STEP);
        setFiles([]);
        setErrors({});
      } catch (error) {
        if (signal?.aborted) return;
        handleError(error, {
          context: "Load helpdesk ticket",
          fallback: "Unable to load the ticket.",
        });
        onCloseRef.current?.();
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [ticketId],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal); // eslint-disable-line react-hooks/set-state-in-effect
    return () => controller.abort();
  }, [load]);

  const t = data?.ticket;
  const roles = data?.roles || {};
  const actions = useMemo(
    () => STEP_ORDER.filter((a) => (data?.actions || []).includes(a)),
    [data],
  );
  const limits = data?.limits || {};
  const remarksMax = limits.remarks || 2000;
  const feedbackMax = limits.feedback || 500;
  // The manager assigning or transferring a resolved ticket reopens it: a reason is needed
  // (hdAllowedActions / ticketAction.php).
  const managerReopen =
    t?.status === "R" && (step === "assign" || step === "transfer");
  const conf =
    managerReopen && STEPS[step]
      ? {
          ...STEPS[step],
          remarks: "required",
          label:
            step === "assign" ? "Reason for reopening" : STEPS[step].label,
          button: step === "assign" ? "Reopen & Assign" : "Reopen & Transfer",
        }
      : STEPS[step];

  /* Files grouped by the log row they came with; files of no row go with the raise. */
  const docsByLog = useMemo(() => {
    const map = {};
    const history = data?.history || [];
    const raiseId = history.find((h) => h.action === "RAISE")?.id || "";
    (data?.documents || []).forEach((d) => {
      const key =
        d.logId && history.some((h) => h.id === d.logId) ? d.logId : raiseId;
      (map[key] = map[key] || []).push(d);
    });
    return map;
  }, [data]);

  const setField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  };

  const chooseStep = (next) => {
    setStep(next);
    setErrors({});
    if (!STEPS[next]?.files) setFiles([]);
  };

  const validate = () => {
    const e = {};
    const remarks = form.remarks.trim();
    if (
      conf.remarks === "required" &&
      !remarks &&
      !((step === "comment" || step === "note") && files.length)
    ) {
      e.remarks = `Please enter the ${conf.label.replace(/\s*\(.*\)$/, "").toLowerCase()}.`;
    }
    if (remarks.length > remarksMax)
      e.remarks = `Must not exceed ${remarksMax} characters.`;
    if (step === "assign" && !form.assignTo)
      e.assignTo = "Please select who should work on it.";
    if (step === "transfer" && !form.deskId)
      e.deskId = "Please select the department.";
    if (step === "priority" && !form.priority)
      e.priority = "Please select the priority.";
    if (step === "confirm" && !form.rating)
      e.rating = "Please rate the support from 1 to 5 stars.";
    if (form.feedback.trim().length > feedbackMax)
      e.feedback = `Must not exceed ${feedbackMax} characters.`;
    return e;
  };

  const submit = async (event) => {
    event?.preventDefault();
    if (saving || !conf) return;
    const found = validate();
    setErrors((current) => ({ ...found, documents: current.documents }));
    if (Object.keys(found).length) {
      focusFirstInvalid();
      return;
    }
    if (
      step === "cancel" &&
      !(await confirmAction(
        "Cancel this ticket?",
        "The helpdesk will stop working on it.",
      ))
    )
      return;

    const payload = { id: ticketId, action: step };
    if (conf.remarks) payload.remarks = form.remarks.trim();
    if (conf.files) payload.files = files;
    if (step === "assign") {
      payload.assignTo = form.assignTo;
      payload.priority = form.assignPriority || t.priority;
    }
    if (step === "transfer") payload.deskId = form.deskId;
    if (step === "priority") payload.priority = form.priority;
    if (step === "confirm") {
      payload.rating = form.rating;
      payload.feedback = form.feedback.trim();
    }

    try {
      setSaving(true);
      const res = await helpdeskTicketAction(payload);
      if (!res?.status) {
        if (res?.errors)
          setErrors((current) => ({ ...current, ...res.errors }));
        throw apiError(res, "Unable to save.");
      }
      notifySuccess(res.message || "Saved.");
      onChanged?.();
      await load();
    } catch (error) {
      const fieldErrors = error?.data?.errors;
      if (fieldErrors && typeof fieldErrors === "object") {
        setErrors((current) => ({ ...current, ...fieldErrors }));
        focusFirstInvalid();
      }
      handleError(error, {
        context: `Helpdesk ${step}`,
        fallback: "Unable to save.",
      });
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (name) =>
    errors[name] && (
      <div className="invalid-feedback d-block">{errors[name]}</div>
    );

  const renderHistory = () => (
    <ol className="hd-tl">
      {(data.history || []).map((h) => {
        const docs = h.action === "RAISE" ? [] : docsByLog[h.id] || [];
        if (EVENT_ICONS[h.action]) {
          const text =
            h.action === "AUTOCLOSE"
              ? EVENT_TEXT.AUTOCLOSE
              : h.remarks && h.action !== "RAISE" && h.action !== "START"
                ? h.remarks
                : `${EVENT_TEXT[h.action] || ""}${h.action === "START" && h.remarks ? `: ${h.remarks}` : ""}`;
          return (
            <li key={h.id} className="hd-tl-item is-event">
              <span className="hd-tl-icon">
                <i
                  className={`ti ${EVENT_ICONS[h.action]}`}
                  aria-hidden="true"
                />
              </span>
              <div className="hd-tl-event">
                {h.action !== "AUTOCLOSE" && (
                  <strong>{h.mine ? "You" : h.by}</strong>
                )}{" "}
                {text}
                <span className="hd-tl-time">{h.on}</span>
                <Files docs={docs} />
              </div>
            </li>
          );
        }
        return (
          <li
            key={h.id}
            className={`hd-tl-item${h.mine ? " is-mine" : ""}${h.internal ? " is-internal" : ""} is-${h.action.toLowerCase()}`}
          >
            <Avatar name={h.by} />
            <div className="hd-msg">
              <div className="hd-msg-head">
                <strong>{h.mine ? "You" : h.by}</strong>
                {h.internal && (
                  <span className="hd-msg-tag is-internal">
                    <i className="ti ti-lock" aria-hidden="true" /> Internal
                    note
                  </span>
                )}
                {MESSAGE_TAG[h.action] && (
                  <span className="hd-msg-tag">{MESSAGE_TAG[h.action]}</span>
                )}
                {h.toText && h.action === "COMMENT" && (
                  <span className="hd-msg-tag">now {h.toText}</span>
                )}
                <span className="hd-tl-time">{h.on}</span>
              </div>
              {h.remarks && <div className="hd-msg-body">{h.remarks}</div>}
              <Files docs={docs} />
            </div>
          </li>
        );
      })}
    </ol>
  );

  const renderStepFields = () => (
    <div className="row g-2">
      {managerReopen && (
        <div className="col-12">
          <div className="alert alert-warning py-2 mb-1 small">
            <i className="ti ti-refresh me-1" aria-hidden="true" />
            This ticket is resolved.{" "}
            {step === "assign"
              ? "Assigning it reopens it, and the due time starts again from now."
              : "Transferring it reopens it for the other department."}
          </div>
        </div>
      )}
      {step === "comment" && t?.status === "R" && roles.raiser && (
        <div className="col-12">
          <div className="alert alert-info py-2 mb-1 small">
            <i className="ti ti-info-circle me-1" aria-hidden="true" />
            Not solved? Use <strong>Reopen</strong> so the helpdesk works on it
            again. A reply leaves the ticket resolved.
          </div>
        </div>
      )}
      {step === "assign" && (
        <div className="col-md-7">
          <label className="form-label">
            Assign to <span className="text-danger">*</span>
          </label>
          <SDLReactSelect
            value={form.assignTo}
            options={data.assignables || []}
            onChange={(v) => setField("assignTo", v)}
            placeholder="Search and select"
            hasError={Boolean(errors.assignTo)}
            maxShown={200}
          />
          {fieldError("assignTo")}
          {!errors.assignTo && (
            <small className="d-block mt-1 text-muted">
              Staff of {t.desk}, its manager and extra members
            </small>
          )}
        </div>
      )}
      {step === "assign" && (
        <div className="col-md-5">
          <label className="form-label">
            Priority <span className="text-danger">*</span>
          </label>
          <SDLReactSelect
            value={form.assignPriority || t.priority}
            options={data.priorities || []}
            onChange={(v) => setField("assignPriority", v)}
            isClearable={false}
            hasError={Boolean(errors.priority)}
          />
          {fieldError("priority")}
          {!errors.priority && (
            <small className="d-block mt-1 text-muted">
              {(form.assignPriority || t.priority) === t.priority
                ? "As raised; change it if needed"
                : managerReopen
                  ? "The due time is worked out from now"
                  : "The due time is worked out again from when it was raised"}
            </small>
          )}
        </div>
      )}
      {step === "transfer" && (
        <div className="col-md-7">
          <label className="form-label">
            Transfer to <span className="text-danger">*</span>
          </label>
          <SDLReactSelect
            value={form.deskId}
            options={data.desks || []}
            onChange={(v) => setField("deskId", v)}
            placeholder="Select the department"
            hasError={Boolean(errors.deskId)}
          />
          {fieldError("deskId")}
        </div>
      )}
      {step === "priority" && (
        <div className="col-md-5">
          <label className="form-label">
            New priority <span className="text-danger">*</span>
          </label>
          <SDLReactSelect
            value={form.priority}
            options={(data.priorities || []).filter(
              (p) => p.value !== t.priority,
            )}
            onChange={(v) => setField("priority", v)}
            hasError={Boolean(errors.priority)}
          />
          {fieldError("priority")}
          {!errors.priority && (
            <small className="d-block mt-1 text-muted">
              The due time is worked out again from when it was raised.
            </small>
          )}
        </div>
      )}
      {step === "confirm" && (
        <>
          <div className="col-12">
            <label className="form-label d-block">
              How was the support? <span className="text-danger">*</span>
            </label>
            <div
              className={`hd-rating ${errors.rating ? "is-invalid" : ""}`}
              role="radiogroup"
              aria-label="Rating"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={form.rating === n}
                  aria-label={`${n} of 5`}
                  className={n <= form.rating ? "is-on" : ""}
                  onClick={() => setField("rating", n)}
                >
                  ★
                </button>
              ))}
            </div>
            {fieldError("rating")}
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor="hd-feedback">
              Feedback (optional)
            </label>
            <textarea
              id="hd-feedback"
              rows={2}
              className={`form-control ${errors.feedback ? "is-invalid" : ""}`}
              value={form.feedback}
              maxLength={feedbackMax}
              onChange={(e) => setField("feedback", e.target.value)}
            />
            <div className="d-flex justify-content-between">
              <div>{fieldError("feedback")}</div>
              <small className="text-muted">
                {form.feedback.trim().length}/{feedbackMax}
              </small>
            </div>
          </div>
        </>
      )}
      {conf.remarks && (
        <div className="col-12">
          <label className="form-label" htmlFor="hd-remarks">
            {conf.label}
            {conf.remarks === "required" && (
              <span className="text-danger"> *</span>
            )}
          </label>
          <textarea
            id="hd-remarks"
            rows={3}
            className={`form-control ${errors.remarks ? "is-invalid" : ""}`}
            value={form.remarks}
            maxLength={remarksMax}
            onChange={(e) => setField("remarks", e.target.value)}
          />
          <div className="d-flex justify-content-between">
            <div>{fieldError("remarks")}</div>
            <small className="text-muted">
              {form.remarks.trim().length}/{remarksMax}
            </small>
          </div>
        </div>
      )}
      {conf.files && (
        <div className="col-12">
          <FilePicker
            id="hd-step-files"
            files={files}
            error={errors.documents}
            disabled={saving}
            onChange={(next, problem) => {
              setFiles(next);
              setErrors((current) => ({ ...current, documents: problem }));
            }}
          />
        </div>
      )}
    </div>
  );

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        role="dialog"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        data-sdl-tip /* the ePortal tooltip for every title="" in the popup */
      >
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl">
          <div className="modal-content">
            <div className="modal-header hd-tk-header">
              <div className="hd-tk-head">
                {t ? (
                  <>
                    <div className="hd-tk-tags">
                      <span className="hd-tk-no">{t.no}</span>
                      <StatusBadge t={t} />
                      <span className="hd-tk-pill">
                        <PriorityTag code={t.priority} text={t.priorityText} />
                      </span>
                      {t.overdue && (
                        <span className="hd-tk-pill is-over">
                          <i className="ti ti-alarm" aria-hidden="true" />{" "}
                          Overdue
                        </span>
                      )}
                    </div>
                    <h4 className="modal-title hd-tk-title">{t.title}</h4>
                  </>
                ) : (
                  <h4 className="modal-title">Ticket</h4>
                )}
              </div>
              <button
                type="button"
                className="btn-close custom-btn-close p-0"
                onClick={onClose}
                aria-label="Close"
                disabled={saving}
              >
                <i className="ti ti-x" />
              </button>
            </div>

            <div className="modal-body hd-tk-body">
              {loading && !data ? (
                <EportalPageLoader />
              ) : (
                t && (
                  <div className="hd-tk">
                    <div className="hd-tk-side">
                      <div className="hd-card">
                        <div className="hd-card-title">Details</div>
                        <Fact icon="ti-building" label="Raised to (helpdesk)">
                          {t.desk}
                        </Fact>
                        <Fact icon="ti-category" label="Category">
                          {t.category}
                        </Fact>
                        <Fact icon="ti-clock" label="Due by">
                          <span className={t.overdue ? "hd-over" : ""}>
                            {t.dueOn}
                          </span>
                        </Fact>
                        <Fact icon="ti-user-check" label="Assigned to">
                          <Person name={t.assignedTo} sub={t.assignedOn} />
                        </Fact>
                        <Fact icon="ti-user-star" label="Helpdesk manager">
                          <Person name={t.manager} />
                        </Fact>
                        <Fact icon="ti-user" label="Raised by">
                          <Person
                            name={t.raisedBy}
                            sub={[t.raisedDept, t.raisedDesig]
                              .filter(Boolean)
                              .join(" - ")}
                          />
                        </Fact>
                        <Fact icon="ti-calendar" label="Raised on">
                          {t.raisedOn}
                        </Fact>
                        {t.resolvedOn && (
                          <Fact icon="ti-circle-check" label="Resolved">
                            <Person name={t.resolvedBy} sub={t.resolvedOn} />
                          </Fact>
                        )}
                        {t.closedOn && (
                          <Fact
                            icon="ti-archive"
                            label={t.status === "X" ? "Cancelled" : "Closed"}
                          >
                            {t.closedOn}
                          </Fact>
                        )}
                        {t.rating && (
                          <Fact icon="ti-star" label="Rating">
                            <Stars value={t.rating} />
                            {t.feedback && (
                              <div className="hd-sub mt-1">{t.feedback}</div>
                            )}
                          </Fact>
                        )}
                        {t.reopenCount > 0 && (
                          <Fact
                            icon="ti-refresh"
                            label="Reopened"
                          >{`${t.reopenCount} time(s)`}</Fact>
                        )}
                      </div>
                    </div>

                    <div className="hd-tk-main">
                      {t.status === "R" && roles.raiser && (
                        <div className="hd-note-box is-ok">
                          <i
                            className="ti ti-circle-check"
                            aria-hidden="true"
                          />
                          <span>
                            This was marked resolved. Please confirm and rate
                            it, or reopen it if the problem is still there. It
                            closes by itself on {t.autoCloseOn}.
                          </span>
                        </div>
                      )}
                      {t.status === "R" && !roles.raiser && (
                        <div className="hd-note-box is-info">
                          <i className="ti ti-hourglass" aria-hidden="true" />
                          <span>
                            Waiting for the raiser to confirm. It closes by
                            itself on {t.autoCloseOn}.
                          </span>
                        </div>
                      )}
                      {t.status === "W" && roles.raiser && (
                        <div className="hd-note-box is-warn">
                          <i className="ti ti-help-circle" aria-hidden="true" />
                          <span>
                            The helpdesk needs information from you. Please
                            reply below.
                          </span>
                        </div>
                      )}

                      <section className="hd-card">
                        <div className="hd-card-head">
                          <Avatar name={t.raisedBy} />
                          <div>
                            <strong>{t.raisedBy}</strong>
                            <div className="hd-sub">
                              raised this ticket · {t.raisedOn}
                              {t.category && ` · ${t.category}`}
                            </div>
                          </div>
                        </div>
                        <div
                          className="hd-descr"
                          dangerouslySetInnerHTML={{ __html: t.descrHtml }}
                        />
                        <Files
                          docs={
                            docsByLog[
                              (data.history || []).find(
                                (h) => h.action === "RAISE",
                              )?.id || ""
                            ] || []
                          }
                        />
                      </section>

                      {t.resolution && (
                        <section className="hd-card is-resolution">
                          <div className="hd-card-title">
                            <i
                              className="ti ti-circle-check"
                              aria-hidden="true"
                            />{" "}
                            Resolution
                          </div>
                          <div className="hd-msg-body">{t.resolution}</div>
                        </section>
                      )}

                      <section className="hd-card">
                        <div className="hd-card-title">
                          Activity{" "}
                          <span className="hd-count">
                            {(data.history || []).length}
                          </span>
                        </div>
                        {renderHistory()}
                      </section>

                      {actions.length > 0 && conf && (
                        <form
                          className="hd-card hd-compose"
                          onSubmit={submit}
                          noValidate
                        >
                          <div className="hd-card-title">Take action</div>
                          {/* Same tabs as the other ePortal pages (Profile Maintenance). */}
                          <SDLTabsComponent
                            tabs={actions.map((a) => ({
                              key: a,
                              label: STEPS[a].tab,
                              disabled: saving,
                            }))}
                            selectedTab={step}
                            onTabChange={chooseStep}
                          >
                            <div className="pt-3">{renderStepFields()}</div>
                          </SDLTabsComponent>
                          <div className="d-flex justify-content-end mt-3">
                            <SaveButton type="submit" isSubmitting={saving}>
                              {conf.button}
                            </SaveButton>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>
            <div className="modal-footer gap-2">
              <CancelButton onClick={onClose} disabled={saving}>
                Close
              </CancelButton>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default HelpdeskTicketModal;
