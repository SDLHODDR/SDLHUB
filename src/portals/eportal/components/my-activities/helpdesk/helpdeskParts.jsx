import { useRef } from "react";
import Badge from "../../../../../shared/components/Badge";
import {
  HD_FILES,
  checkFiles,
  formatSize,
} from "../../../constants/helpdeskConstants";

/* Pieces shared by My Activities > Helpdesk and its popups. */

/* Bootstrap colour from the backend's status colour name. */
const BADGE_CLASS = {
  info: "bg-info text-dark",
  primary: "bg-primary",
  warning: "bg-warning text-dark",
  secondary: "bg-secondary",
  success: "badge-success",
  dark: "bg-dark",
  danger: "bg-danger",
};

export const StatusBadge = ({ t }) => (
  <Badge
    text={t.statusText}
    className={BADGE_CLASS[t.statusColor] || "bg-secondary"}
  />
);

export const PriorityTag = ({ code, text }) => (
  <span className={`hd-pri hd-pri-${code}`}>{text || code}</span>
);

export const Stars = ({ value }) =>
  value ? (
    <span
      className="hd-stars"
      title={`${value} of 5`}
      aria-label={`Rated ${value} of 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= value ? "" : "is-off"} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  ) : null;

/*
 * "Attach files" button with the chosen files listed under it.
 *   files: File[]; onChange(files, problem) — problem "" when fine.
 */
export const FilePicker = ({ id, files, onChange, error, disabled }) => {
  const inputRef = useRef(null);

  const add = (event) => {
    const next = [...files, ...Array.from(event.target.files || [])];
    event.target.value = "";
    const problem = checkFiles(next);
    onChange(problem ? files : next, problem);
  };

  const remove = (index) =>
    onChange(
      files.filter((_, i) => i !== index),
      "",
    );

  return (
    <div>
      <input
        id={id}
        ref={inputRef}
        type="file"
        multiple
        className="d-none"
        accept={HD_FILES.EXTENSIONS.map((e) => `.${e}`).join(",")}
        onChange={add}
      />
      <button
        type="button"
        className={`btn btn-sm btn-outline-secondary ${error ? "is-invalid" : ""}`}
        onClick={() => inputRef.current?.click()}
        disabled={disabled || files.length >= HD_FILES.MAX_COUNT}
      >
        <i className="ti ti-paperclip me-1" aria-hidden="true" />
        Attach files
      </button>
      <small className="text-muted ms-2">
        Up to {HD_FILES.MAX_COUNT}, {HD_FILES.MAX_LABEL} each (
        {HD_FILES.TYPES_LABEL})
      </small>
      {files.length > 0 && (
        <div className="hd-chosen">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`}>
              <i className="ti ti-file" aria-hidden="true" />
              {f.name} ({formatSize(f.size)})
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Remove ${f.name}`}
                disabled={disabled}
              >
                <i className="ti ti-x" />
              </button>
            </span>
          ))}
        </div>
      )}
      {error && <div className="invalid-feedback d-block">{error}</div>}
    </div>
  );
};
