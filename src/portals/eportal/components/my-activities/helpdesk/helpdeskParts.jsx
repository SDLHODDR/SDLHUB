import { useEffect, useMemo, useRef, useState } from "react";
import Badge from "../../../../../shared/components/Badge";
import ModalPortal from "../../../../../shared/components/ModalPortal";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import {
  HD_FILES,
  checkFiles,
  formatSize,
} from "../../../constants/helpdeskConstants";

/* Pieces shared by My Activities > Helpdesk and its popups. */

/* How a file can be shown in the preview: image, pdf, text, or none (Word / Excel: download). */
const previewKind = (name = "", type = "") => {
  const ext = String(name).split(".").pop().toLowerCase();
  if (/^image\/(png|jpe?g|gif|webp)$/i.test(type) || ["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) return "image";
  if (type === "application/pdf" || ext === "pdf") return "pdf";
  if (type === "text/plain" || ext === "txt") return "text";
  return "none";
};

/*
 * An attached file shown over the page (not in a new tab, where people looked for a way
 * back): image or PDF in the popup, with Download and Close. Word / Excel can't be shown
 * in the browser: a note and Download. file = { name, url (blob: URL), type? }.
 * Escape closes only this popup, not the ticket under it.
 */
export const FilePreview = ({ file, onClose }) => {
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [onClose]);

  if (!file) return null;
  const kind = previewKind(file.name, file.type);
  return (
    <ModalPortal>
      <div
        className="modal fade show d-block hd-preview"
        tabIndex="-1"
        role="dialog"
        aria-label={`Preview of ${file.name}`}
        style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
        onClick={(e) => e.target === e.currentTarget && onClose()}
        data-sdl-tip
      >
        <div className="modal-dialog modal-dialog-centered modal-xl">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title hd-preview-name" title={file.name}>
                <i className="ti ti-paperclip me-1" aria-hidden="true" />
                {file.name}
              </h4>
              <button type="button" className="btn-close custom-btn-close p-0" onClick={onClose} aria-label="Close">
                <i className="ti ti-x" />
              </button>
            </div>
            <div className="modal-body hd-preview-body">
              {kind === "image" && <img src={file.url} alt={file.name} />}
              {(kind === "pdf" || kind === "text") && <iframe src={file.url} title={file.name} />}
              {kind === "none" && (
                <div className="hd-preview-none">
                  <i className="ti ti-file-text" aria-hidden="true" />
                  <p>This file (Word / Excel) can't be shown here. Download it to open it on your computer.</p>
                </div>
              )}
            </div>
            <div className="modal-footer gap-2">
              <a className="btn btn-outline-secondary" href={file.url} download={file.name}>
                <i className="ti ti-download me-1" aria-hidden="true" />
                Download
              </a>
              <CancelButton onClick={onClose}>Close</CancelButton>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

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

/* "2026-12-29-1530" for a pasted screenshot's file name. */
const stamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

/*
 * A pasted image as an attachment: PNG as copied, or JPEG when the PNG is over the size
 * limit (a full-screen screenshot can be). Resolves to a File, or the original if it can't
 * be made smaller.
 */
const pastedImageFile = async (blob, n) => {
  const base = `screenshot-${stamp()}${n > 0 ? `-${n + 1}` : ""}`;
  if (blob.size <= HD_FILES.MAX_BYTES) return new File([blob], `${base}.png`, { type: blob.type || "image/png" });
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    for (const quality of [0.85, 0.7, 0.55]) {
      const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (jpeg && jpeg.size <= HD_FILES.MAX_BYTES) return new File([jpeg], `${base}.jpg`, { type: "image/jpeg" });
    }
  } catch {
    // Fall through: checkFiles reports the size.
  }
  return new File([blob], `${base}.png`, { type: blob.type || "image/png" });
};

/*
 * "Attach files" button with the chosen files listed under it.
 *   files: File[]; onChange(files, problem) — problem "" when fine.
 * A screenshot pasted with Ctrl+V anywhere in the open popup is attached too (text pastes as
 * usual). Only one picker is on screen at a time, so it listens on the whole page.
 */
export const FilePicker = ({ id, files, onChange, error, disabled }) => {
  const inputRef = useRef(null);
  const [pasted, setPasted] = useState(""); // short note after a paste
  const [preview, setPreview] = useState(null); // chosen file shown in FilePreview
  // The latest files / onChange for the paste listener (set up once).
  const latest = useRef({ files, onChange, disabled });
  useEffect(() => {
    latest.current = { files, onChange, disabled };
  });

  const addFiles = (current, added) => {
    const next = [...current, ...added];
    const problem = checkFiles(next);
    latest.current.onChange(problem ? current : next, problem);
    return !problem;
  };

  const add = (event) => {
    const chosen = Array.from(event.target.files || []);
    event.target.value = "";
    addFiles(files, chosen);
  };

  useEffect(() => {
    const onPaste = async (event) => {
      const items = Array.from(event.clipboardData?.items || []);
      const images = items.filter((it) => it.kind === "file" && it.type.startsWith("image/")).map((it) => it.getAsFile()).filter(Boolean);
      if (!images.length) return; // text: paste as usual
      event.preventDefault(); // not into the text box
      const { files: current, disabled: off } = latest.current;
      if (off) return;
      const made = await Promise.all(images.map((img, n) => pastedImageFile(img, n)));
      if (addFiles(current, made)) {
        setPasted(made.length === 1 ? `Screenshot attached: ${made[0].name}` : `${made.length} screenshots attached.`);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  // Preview addresses of the chosen files (to check them before sending); freed when they change.
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const isImage = (f) => /^image\/(png|jpe?g)$/i.test(f.type) || /\.(png|jpe?g)$/i.test(f.name);

  useEffect(() => {
    if (!pasted) return undefined;
    const t = setTimeout(() => setPasted(""), 4000);
    return () => clearTimeout(t);
  }, [pasted]);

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
        {HD_FILES.TYPES_LABEL}). Or paste a screenshot with Ctrl+V.
      </small>
      {files.length > 0 && (
        <div className="hd-chosen">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`}>
              {/* Opens the file in the preview popup, to check it before sending. */}
              <button
                type="button"
                className="hd-chosen-open"
                title={`View ${f.name}`}
                onClick={() => setPreview({ name: f.name, url: urls[i], type: f.type })}
              >
                {isImage(f) ? (
                  <img src={urls[i]} alt="" className="hd-chosen-thumb" />
                ) : (
                  <i className="ti ti-file" aria-hidden="true" />
                )}
                {f.name} ({formatSize(f.size)})
              </button>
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
      {pasted && !error && (
        <div className="form-text text-success" role="status">
          <i className="ti ti-check me-1" aria-hidden="true" />
          {pasted}
        </div>
      )}
      {error && <div className="invalid-feedback d-block">{error}</div>}
      {preview && <FilePreview file={preview} onClose={() => setPreview(null)} />}
    </div>
  );
};
