import { useEffect } from "react";
import ModalPortal from "./ModalPortal";

/*
 * Full-screen photo viewer (as in chat apps): the picture large on a dark
 * background, the name below it. Closes with the X, Esc or a click outside the
 * picture. Mounted only while open.
 *
 * Optional `actions`: [{ label, icon, onClick }] shown under the caption
 * (e.g. "Change photo" on the employee's own profile).
 */
const SDLImageViewer = ({ src, alt = "", caption = "", subCaption = "", actions = [], onClose }) => {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <ModalPortal>
      <div
        className="sdl-image-viewer"
        role="dialog"
        aria-modal="true"
        aria-label={caption || alt || "Photo"}
        onClick={onClose}
      >
        <button type="button" className="sdl-image-viewer__close" aria-label="Close" onClick={onClose}>
          <i className="ti ti-x" />
        </button>

        <figure className="sdl-image-viewer__figure" onClick={(e) => e.stopPropagation()}>
          <img src={src} alt={alt} className="sdl-image-viewer__img" />
          {(caption || subCaption || actions.length > 0) && (
            <figcaption className="sdl-image-viewer__caption">
              {caption && <div className="sdl-image-viewer__title">{caption}</div>}
              {subCaption && <div className="sdl-image-viewer__sub">{subCaption}</div>}
              {actions.length > 0 && (
                <div className="sdl-image-viewer__actions">
                  {actions.map((a) => (
                    <button key={a.label} type="button" className="btn btn-sm btn-light" onClick={a.onClick}>
                      {a.icon && <i className={`${a.icon} me-1`} />}
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </figcaption>
          )}
        </figure>
      </div>
    </ModalPortal>
  );
};

export default SDLImageViewer;
