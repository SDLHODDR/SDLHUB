import { useState } from "react";
import { Link } from "react-router-dom";
import ModalPortal from "../../../shared/components/ModalPortal";
import SDLReactSelect from "../../../shared/components/form/SDLReactSelect";
import SDLtextEditor from "../../../shared/components/editor/SDLtextEditor";
import SaveButton from "../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../shared/components/buttons/CancelButton";
import {
  validateFields,
  validateRequired,
  validateLength,
  hasErrors,
} from "../../../shared/validation";
import { handleError, apiError } from "../../../shared/services/errorHandler";
import { notifySuccess } from "../../../shared/services/alertService";
import { stripHtmlToText } from "../../../shared/utils/formatUtils";
import { focusFirstInvalid } from "../../../shared/utils/focusFirstInvalid";
import { raiseHelpdeskTicket } from "../services/helpdeskService";
import { FilePicker } from "../components/my-activities/helpdesk/helpdeskParts";
import "../assets/css/helpdesk.css";

const EDITOR_TOOLBAR = [
  "bold",
  "italic",
  "underline",
  "separator",
  "numberedList",
  "bulletList",
];
const textLength = (html) => stripHtmlToText(html).trim().length;

/* Calendar time (the due time is the raise time + these hours). */
const hoursText = (h) =>
  h % 24 === 0 ? `${h / 24} day${h === 24 ? "" : "s"}` : `${h} hours`;

/*
 * Raise a ticket to a department's helpdesk.
 *   desks       [{ value, label }]  departments that accept tickets
 *   categories  [{ value, label }]  EPT_MASTER_DATA HELPDESK_CATEGORY
 *   priorities  [{ value, label }]  U H M L
 *   dueHours    { U: 4, ... }       target time to resolve, by priority
 *   limits      { title, descr }
 */
const HelpdeskNewTicketModal = ({
  desks = [],
  categories = [],
  priorities = [],
  dueHours = {},
  limits = {},
  isAdmin = false,
  onClose,
  onSaved,
}) => {
  const titleMax = limits.title || 200;
  const descrMax = limits.descr || 2000;
  const [form, setForm] = useState({
    deskId: "",
    category: "",
    priority: "M",
    title: "",
    description: "",
  });
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const setField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  };

  const validate = () => {
    const found = validateFields(form, {
      deskId: [validateRequired, { message: "Please select the department." }],
      category: [validateRequired, { message: "Please select the category." }],
      priority: [validateRequired, { message: "Please select the priority." }],
      title: [
        [validateRequired, { message: "Please enter the subject." }],
        [validateLength, { max: titleMax, label: "Subject" }],
      ],
    });
    const n = textLength(form.description);
    if (n === 0) found.description = "Please describe the problem.";
    else if (n > descrMax)
      found.description = `Description must not exceed ${descrMax} characters.`;
    return found;
  };

  const handleSave = async (event) => {
    event?.preventDefault();
    if (saving) return;
    const found = validate();
    setErrors((current) => ({ ...found, documents: current.documents }));
    if (hasErrors(found)) {
      focusFirstInvalid();
      return;
    }
    try {
      setSaving(true);
      const res = await raiseHelpdeskTicket({
        ...form,
        title: form.title.trim(),
        files,
      });
      if (!res?.status) {
        if (res?.errors)
          setErrors((current) => ({ ...current, ...res.errors }));
        throw apiError(res, "Unable to raise the ticket.");
      }
      notifySuccess(res.message || "Ticket raised.");
      onSaved?.(res.data);
    } catch (error) {
      const fieldErrors = error?.data?.errors;
      if (fieldErrors && typeof fieldErrors === "object") {
        setErrors((current) => ({ ...current, ...fieldErrors }));
        focusFirstInvalid();
      }
      handleError(error, {
        context: "Raise helpdesk ticket",
        fallback: "Unable to raise the ticket.",
      });
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (name) =>
    errors[name] && (
      <div className="invalid-feedback d-block">{errors[name]}</div>
    );
  const due = dueHours[form.priority];

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        role="dialog"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        data-sdl-tip /* the ePortal tooltip for every title="" in the popup */
      >
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">New Ticket</h4>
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

            <form onSubmit={handleSave} noValidate className="hd-modal-form">
              <div className="modal-body">
                {desks.length === 0 ? (
                  <div className="hd-note-box is-warn">
                    No department accepts tickets yet.{" "}
                    {isAdmin ? (
                      <>
                        Add one in{" "}
                        <Link to="/eportal/helpdesk-setup" onClick={onClose}>
                          Maintenance &gt; Helpdesk Setup
                        </Link>
                        .
                      </>
                    ) : (
                      "Please contact the ePortal administrator."
                    )}
                  </div>
                ) : (
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label">
                        Department <span className="text-danger">*</span>
                      </label>
                      <SDLReactSelect
                        value={form.deskId}
                        options={desks}
                        onChange={(v) => setField("deskId", v)}
                        placeholder="Who should solve it?"
                        hasError={Boolean(errors.deskId)}
                      />
                      {fieldError("deskId")}
                    </div>
                    <div className="col-md-3 col-6">
                      <label className="form-label">
                        Category <span className="text-danger">*</span>
                      </label>
                      <SDLReactSelect
                        value={form.category}
                        options={categories}
                        onChange={(v) => setField("category", v)}
                        placeholder="Select"
                        hasError={Boolean(errors.category)}
                      />
                      {fieldError("category")}
                    </div>
                    <div className="col-md-3 col-6">
                      <label className="form-label">
                        Priority <span className="text-danger">*</span>
                      </label>
                      <SDLReactSelect
                        value={form.priority}
                        options={priorities}
                        onChange={(v) => setField("priority", v)}
                        isClearable={false}
                        hasError={Boolean(errors.priority)}
                      />
                      {fieldError("priority")}
                      {!errors.priority && due && (
                        <small className="d-block mt-1 text-muted">
                          Target: within {hoursText(due)}
                        </small>
                      )}
                    </div>

                    <div className="col-12">
                      <label className="form-label" htmlFor="hd-title">
                        Subject <span className="text-danger">*</span>
                      </label>
                      <input
                        id="hd-title"
                        type="text"
                        className={`form-control ${errors.title ? "is-invalid" : ""}`}
                        value={form.title}
                        maxLength={titleMax}
                        placeholder="In one line, what is the problem?"
                        onChange={(e) => setField("title", e.target.value)}
                      />
                      {fieldError("title")}
                    </div>

                    <div className="col-12">
                      <label className="form-label">
                        Description <span className="text-danger">*</span>
                      </label>
                      <div className={errors.description ? "is-invalid" : ""}>
                        <SDLtextEditor
                          value={form.description}
                          onChange={(e) =>
                            setField("description", e.target.value)
                          }
                          placeholder="What happens, since when, what you have tried, any error message..."
                          toolbarConfig={EDITOR_TOOLBAR}
                          containerProps={{ style: { minHeight: 140 } }}
                        />
                      </div>
                      <div className="d-flex justify-content-between">
                        <div>{fieldError("description")}</div>
                        <small className="text-muted">
                          {textLength(form.description)}/{descrMax}
                        </small>
                      </div>
                    </div>

                    <div className="col-12">
                      <label className="form-label" htmlFor="hd-files">
                        Attachments
                      </label>
                      <FilePicker
                        id="hd-files"
                        files={files}
                        error={errors.documents}
                        disabled={saving}
                        onChange={(next, problem) => {
                          setFiles(next);
                          setErrors((current) => ({
                            ...current,
                            documents: problem,
                          }));
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer gap-2">
                <CancelButton onClick={onClose} disabled={saving} />
                {desks.length > 0 && (
                  <SaveButton type="submit" isSubmitting={saving}>
                    Raise Ticket
                  </SaveButton>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default HelpdeskNewTicketModal;
