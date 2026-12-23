import { useEffect, useRef, useState } from "react";
import ModalPortal from "./ModalPortal";
import CancelButton from "./buttons/CancelButton";

/*
 * Crop a photo to a square before it is uploaded (e.g. the profile picture): drag to move it,
 * zoom with the slider or the mouse wheel, rotate in steps of 90°. The circle shows how the
 * round avatar will look. Keyboard: arrow keys move, + / - zoom.
 *
 * Props: file (the picked image), onCancel(), onDone(blob: square JPEG of `size` px), busy, title.
 */

const MAX_ZOOM = 4;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const SDLPhotoCropper = ({ file, onCancel, onDone, busy = false, title = "Adjust photo", size = 600 }) => {
  const [img, setImg] = useState(null); // HTMLImageElement once loaded
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState(320); // the crop square's size on screen (px)
  const [zoom, setZoom] = useState(1);
  const [rotate, setRotate] = useState(0); // 0, 90, 180, 270
  const [pos, setPos] = useState({ x: 0, y: 0 }); // image centre from the square's centre (screen px)
  const [making, setMaking] = useState(false);
  const boxRef = useRef(null);
  const drag = useRef(null);

  // Load the picked file.
  useEffect(() => {
    // An image whose effect was cleaned up (StrictMode runs effects twice, or another file was
    // picked) is ignored: revoking its URL makes it fail, which isn't the file's fault.
    let active = true;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (!active) return;
      setFailed(false);
      setImg(image);
    };
    image.onerror = () => active && setFailed(true);
    image.src = url;
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // The square fits the dialog (narrow screens too).
  useEffect(() => {
    const fit = () => setView(Math.round(clamp(window.innerWidth - 80, 220, 360)));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const turned = rotate % 180 !== 0;
  const w = img ? (turned ? img.naturalHeight : img.naturalWidth) : 1; // as shown, after rotating
  const h = img ? (turned ? img.naturalWidth : img.naturalHeight) : 1;
  const cover = Math.max(view / w, view / h); // smallest scale that fills the square
  const scale = cover * zoom;

  // Keeps the image covering the whole square.
  const limit = (p, s = scale) => {
    const mx = Math.max(0, (w * s - view) / 2);
    const my = Math.max(0, (h * s - view) / 2);
    return { x: clamp(p.x, -mx, mx), y: clamp(p.y, -my, my) };
  };
  const at = limit(pos); // within bounds after a rotate or resize too

  const setZoomKeep = (next) => {
    const z = clamp(next, 1, MAX_ZOOM);
    const ratio = z / zoom; // zoom about the square's centre
    setZoom(z);
    setPos(limit({ x: at.x * ratio, y: at.y * ratio }, cover * z));
  };

  // Mouse wheel zoom (needs a non-passive listener).
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      setZoomKeep(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }); // the handler sees this render's zoom and position

  const onPointerDown = (e) => {
    if (!img || busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, start: at };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setPos(limit({ x: d.start.x + e.clientX - d.sx, y: d.start.y + e.clientY - d.sy }));
  };
  const onPointerUp = (e) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  const onKeyDown = (e) => {
    const step = e.shiftKey ? 20 : 5;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      setPos(limit({ x: at.x + moves[e.key][0], y: at.y + moves[e.key][1] }));
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      setZoomKeep(zoom + 0.1);
    } else if (e.key === "-") {
      e.preventDefault();
      setZoomKeep(zoom - 0.1);
    }
  };

  const reset = () => {
    setZoom(1);
    setRotate(0);
    setPos({ x: 0, y: 0 });
  };

  // Draws what the square shows into a `size` px canvas.
  const save = () => {
    if (!img || making || busy) return;
    setMaking(true);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const f = size / view;
    ctx.fillStyle = "#ffffff"; // transparent PNGs get a white background
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = "high";
    ctx.translate(size / 2 + at.x * f, size / 2 + at.y * f);
    ctx.rotate((rotate * Math.PI) / 180);
    ctx.scale(scale * f, scale * f);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    canvas.toBlob(
      (blob) => {
        setMaking(false);
        if (blob) onDone(blob);
      },
      "image/jpeg",
      0.9,
    );
  };

  const working = busy || making;

  return (
    <ModalPortal>
      <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div className="modal-dialog modal-dialog-centered sdl-cropper-dialog">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">{title}</h5>
              <button type="button" className="close" aria-label="Close" onClick={onCancel} disabled={working}>
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <div className="modal-body">
              {failed ? (
                <p className="text-danger mb-0">This image can&apos;t be opened. Please choose another one.</p>
              ) : (
                <>
                  <div
                    ref={boxRef}
                    className="sdl-cropper-box"
                    style={{ width: view, height: view }}
                    tabIndex={0}
                    role="application"
                    aria-label="Photo crop area: drag or use the arrow keys to move the photo, + and - to zoom"
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                    onKeyDown={onKeyDown}
                  >
                    {img ? (
                      <img
                        src={img.src}
                        alt=""
                        draggable={false}
                        className="sdl-cropper-img"
                        style={{
                          width: img.naturalWidth,
                          height: img.naturalHeight,
                          transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px) rotate(${rotate}deg) scale(${scale})`,
                        }}
                      />
                    ) : (
                      <div className="sdl-cropper-loading">
                        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                        Loading...
                      </div>
                    )}
                    <div className="sdl-cropper-mask" aria-hidden="true" />
                  </div>

                  <div className="sdl-cropper-tools">
                    <button
                      type="button"
                      className="btn btn-sm btn-light"
                      onClick={() => setZoomKeep(zoom - 0.2)}
                      disabled={!img || working || zoom <= 1}
                      aria-label="Zoom out"
                    >
                      <i className="ti ti-zoom-out" />
                    </button>
                    <input
                      type="range"
                      className="form-range"
                      min={1}
                      max={MAX_ZOOM}
                      step={0.01}
                      value={zoom}
                      onChange={(e) => setZoomKeep(Number(e.target.value))}
                      disabled={!img || working}
                      aria-label="Zoom"
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-light"
                      onClick={() => setZoomKeep(zoom + 0.2)}
                      disabled={!img || working || zoom >= MAX_ZOOM}
                      aria-label="Zoom in"
                    >
                      <i className="ti ti-zoom-in" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-light"
                      onClick={() => setRotate((r) => (r + 90) % 360)}
                      disabled={!img || working}
                      aria-label="Rotate"
                      title="Rotate"
                    >
                      <i className="ti ti-rotate-clockwise" />
                    </button>
                    <button type="button" className="btn btn-sm btn-light" onClick={reset} disabled={!img || working} title="Reset">
                      <i className="ti ti-refresh" />
                    </button>
                  </div>
                  <div className="form-text text-center">Drag the photo to place it in the circle; zoom to fit.</div>
                </>
              )}
            </div>
            <div className="modal-footer gap-2">
              {!failed && (
                <button type="button" className="btn btn-primary" onClick={save} disabled={!img || working}>
                  {working ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <i className="ti ti-check me-1" />
                      Set as photo
                    </>
                  )}
                </button>
              )}
              <CancelButton onClick={onCancel} disabled={working} />
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default SDLPhotoCropper;
