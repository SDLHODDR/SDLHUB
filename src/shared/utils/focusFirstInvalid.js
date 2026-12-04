/*
 * Form validation standard (ePortal): when a form fails validation, show the
 * errors inline under each field (no popup) and move the cursor to the first
 * field with an error.
 *
 * Call after setting the errors state; it waits for React to render the
 * "is-invalid" classes. `container` is the form / modal element, or omitted for
 * the open modal (or the whole page).
 */

const FOCUSABLE =
  'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

export const focusFirstInvalid = (container) => {
  setTimeout(() => {
    const root =
      container ||
      document.querySelector(".modal.show") ||
      document;

    // Bootstrap fields use "is-invalid"; PrimeReact ones (SDLCalendar) use "p-invalid".
    const invalid = root.querySelector(".is-invalid, .p-invalid");
    if (!invalid) return;

    // The invalid element itself, or the first field inside it (react-select,
    // date pickers and editors put "is-invalid" on a wrapper).
    const field = invalid.matches(FOCUSABLE) ? invalid : invalid.querySelector(FOCUSABLE);

    invalid.scrollIntoView({ block: "center", behavior: "smooth" });
    field?.focus({ preventScroll: true });
  }, 0);
};
