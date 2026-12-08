import { useId, useRef } from "react";
import "./eppFilePicker.css";

const formatSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/*
 * Several documents for an EPP form (the old "Document" + "Add More"): a button to choose
 * files, then the chosen ones listed with size and a remove button.
 *   files, onChange(files)   File[]
 *   max                      most files allowed (the button hides at the limit)
 *   accept                   input accept list
 *   maxBytes                 files larger than this are refused (onReject(message))
 *   maxTotalBytes            optional: files that would take the total over this are refused
 */
const EppFilePicker = ({
  label = "Documents",
  files = [],
  onChange,
  max = 5,
  accept = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png",
  maxBytes = 2 * 1024 * 1024,
  maxTotalBytes = null,
  hint = "PDF, Word, Excel, JPG or PNG, up to 2 MB each.",
  error,
  onReject,
  disabled = false,
}) => {
  const inputId = useId();
  const inputRef = useRef(null);

  const add = (event) => {
    const picked = Array.from(event.target.files || []);
    event.target.value = ""; // the same file can be picked again after removing it
    const tooBig = picked.filter((file) => file.size > maxBytes);
    const room = Math.max(0, max - files.length);
    const fits = picked.filter((file) => file.size <= maxBytes);
    // Within the total size: files are taken in order while they still fit.
    let total = files.reduce((sum, file) => sum + file.size, 0);
    const ok = [];
    const overTotal = [];
    fits.slice(0, room).forEach((file) => {
      if (maxTotalBytes && total + file.size > maxTotalBytes)
        overTotal.push(file);
      else {
        ok.push(file);
        total += file.size;
      }
    });
    if (tooBig.length)
      onReject?.(
        `${tooBig.map((f) => f.name).join(", ")}: larger than ${formatSize(maxBytes)}.`,
      );
    else if (overTotal.length)
      onReject?.(
        `${overTotal.map((f) => f.name).join(", ")}: not added, all documents together can be at most ${formatSize(maxTotalBytes)}.`,
      );
    else if (fits.length > room)
      onReject?.(`You can attach at most ${max} documents.`);
    if (ok.length) onChange([...files, ...ok]);
  };

  const remove = (index) => onChange(files.filter((_, i) => i !== index));

  return (
    <div className="epp-files">
      <label className="form-label d-block" htmlFor={inputId}>
        {label}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        multiple
        accept={accept}
        className="d-none"
        onChange={add}
        disabled={disabled}
      />

      {files.length > 0 && (
        <ul className="epp-files-list">
          {files.map((file, index) => (
            <li key={`${file.name}-${file.size}-${index}`}>
              <i className="ti ti-file-text" />
              <span className="epp-files-name" title={file.name}>
                {file.name}
              </span>
              <span className="epp-files-size">{formatSize(file.size)}</span>
              <button
                type="button"
                className="epp-files-remove"
                onClick={() => remove(index)}
                disabled={disabled}
                aria-label={`Remove ${file.name}`}
                title="Remove"
              >
                <i className="ti ti-x" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {files.length < max && (
        <button
          type="button"
          className={`btn btn-outline-primary btn-sm epp-files-add${error ? " is-invalid" : ""}`}
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          <i className="ti ti-paperclip me-1" />
          {files.length ? "Add More" : "Choose Files"}
        </button>
      )}
      <div className="epp-files-hint">
        {hint} {max > 1 && `Up to ${max} files`}
        {maxTotalBytes ? `, ${formatSize(maxTotalBytes)} in total` : ""}
        {max > 1 && "."}
        {maxTotalBytes && files.length > 0 && (
          <span className="epp-files-total">
            {" "}
            Chosen: {formatSize(files.reduce((sum, f) => sum + f.size, 0))}.
          </span>
        )}
      </div>
      {error && <div className="invalid-feedback d-block">{error}</div>}
    </div>
  );
};

export default EppFilePicker;
