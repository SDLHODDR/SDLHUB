/*
 * A print button (printer icon + text). Pass `busy` while the PDF is being made.
 *   children  the text (default "Print"), e.g. "Summary"
 */
const PrintButton = ({ onClick, disabled = false, busy = false, className = "", children = "Print", ...props }) => (
  <button
    type="button"
    className={`btn btn-primary ${className}`.trim()}
    onClick={onClick}
    disabled={disabled || busy}
    {...props}
  >
    <i className="ti ti-printer me-1" />
    {busy ? "Printing..." : children}
  </button>
);

export default PrintButton;
