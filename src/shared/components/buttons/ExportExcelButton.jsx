/*
 * The one "Export Excel" button used across the ePortal: green, spreadsheet
 * icon, same label everywhere. While `busy` it shows a spinner and is disabled,
 * so the export cannot be started twice.
 */
const ExportExcelButton = ({
  onClick,
  disabled = false,
  busy = false,
  label = "Export Excel",
  className = "",
  title = "Export to Excel",
  ...props
}) => (
  <button
    type="button"
    className={`btn btn-success d-inline-flex align-items-center ${className}`.trim()}
    onClick={onClick}
    disabled={disabled || busy}
    title={title}
    {...props}
  >
    {busy ? (
      <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
    ) : (
      <i className="ti ti-file-spreadsheet me-2" aria-hidden="true" />
    )}
    {busy ? "Exporting..." : label}
  </button>
);

export default ExportExcelButton;
