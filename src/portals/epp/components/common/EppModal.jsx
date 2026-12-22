import { useEffect } from "react";
import { createPortal } from "react-dom";

/*
 * Popup for EPP screens (theme modal markup): title, body and footer.
 * Esc and a click outside close it unless `busy`.
 *   size   "sm" | "lg" | "xl" | undefined (default width)
 *   dialogClassName  extra class on .modal-dialog (e.g. a custom width)
 *   onSubmit  when given, the body + footer are a <form> (Enter submits)
 */
const EppModal = ({
  title,
  subtitle,
  size,
  dialogClassName,
  busy = false,
  onClose,
  onSubmit,
  footer,
  children,
}) => {
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const inner = (
    <>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-footer gap-2">{footer}</div>}
    </>
  );

  return createPortal(
    <div
      className="modal fade show d-block epp-modal"
      tabIndex="-1"
      role="dialog"
      aria-modal="true"
      style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      <div className={`modal-dialog modal-dialog-centered${size ? ` modal-${size}` : ""}${dialogClassName ? ` ${dialogClassName}` : ""}`}>
        <div className="modal-content">
          <div className="modal-header">
            <div className="d-flex align-items-center gap-2">
              <h4 className="modal-title">{title}</h4>
              {subtitle && <span className="text-muted fs-13">{subtitle}</span>}
            </div>
            <button
              type="button"
              className="btn-close custom-btn-close p-0"
              onClick={onClose}
              disabled={busy}
              aria-label="Close"
            >
              <i className="ti ti-x" />
            </button>
          </div>
          {onSubmit ? (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (!busy) onSubmit();
              }}
            >
              {inner}
            </form>
          ) : (
            inner
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default EppModal;
