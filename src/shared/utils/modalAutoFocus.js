/*
 * Keyboard use: when any modal opens, put the cursor in its first field, so
 * the user can start typing and Tab through the form without the mouse.
 *
 * Works for both kinds of modal in the app:
 *  - React-rendered ones (<div className="modal show d-block">), seen with a
 *    MutationObserver when they appear or get the "show" class;
 *  - Bootstrap JS ones, through their "shown.bs.modal" event.
 * A modal that already has the focus inside it (e.g. a field with autoFocus)
 * is left alone. Installed once, in main.jsx.
 */

const FIELD_SELECTOR = [
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"])',
  "select",
  "textarea",
  '[contenteditable="true"]',
].join(",");

const isUsable = (el) =>
  !el.disabled &&
  !el.readOnly &&
  el.getAttribute("tabindex") !== "-1" &&
  el.getAttribute("aria-hidden") !== "true" &&
  // Rendered and visible (offsetParent is null for display:none ancestors).
  el.offsetParent !== null;

const firstField = (modal) =>
  Array.from(modal.querySelectorAll(FIELD_SELECTOR)).find(isUsable) || null;

// Fields of a modal can arrive after it opens (data loading), so try a few times.
const RETRY_DELAYS_MS = [0, 100, 250, 500, 1000];

const focused = new WeakSet();

const focusFirstField = (modal) => {
  if (focused.has(modal)) return;
  focused.add(modal);

  let attempt = 0;
  const tryFocus = () => {
    // The user (or the modal itself) already moved into it, or it closed.
    if (!modal.isConnected || modal.contains(document.activeElement)) return;

    const field = firstField(modal);
    if (field) {
      field.focus({ preventScroll: true });
      return;
    }

    attempt += 1;
    if (attempt < RETRY_DELAYS_MS.length) {
      setTimeout(tryFocus, RETRY_DELAYS_MS[attempt]);
    }
  };

  setTimeout(tryFocus, RETRY_DELAYS_MS[0]);
};

const isOpenModal = (el) =>
  el instanceof Element && el.classList.contains("modal") && el.classList.contains("show");

const handleElement = (el) => {
  if (!(el instanceof Element)) return;
  if (isOpenModal(el)) focusFirstField(el);
  el.querySelectorAll?.(".modal.show").forEach(focusFirstField);
};

let installed = false;

export const installModalAutoFocus = () => {
  if (installed || typeof document === "undefined") return;
  installed = true;

  document.addEventListener("shown.bs.modal", (e) => focusFirstField(e.target));

  // A modal that is closed (loses "show") and opened again gets focus again.
  document.addEventListener("hidden.bs.modal", (e) => focused.delete(e.target));

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList") {
        m.addedNodes.forEach(handleElement);
      } else if (m.type === "attributes" && m.target instanceof Element) {
        if (isOpenModal(m.target)) {
          focusFirstField(m.target);
        } else if (m.target.classList.contains("modal")) {
          focused.delete(m.target);
        }
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
};
