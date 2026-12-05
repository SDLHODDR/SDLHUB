/*
 * "Add New" button for EPP screens: theme primary, the same 40px height as the search box
 * (SDLSearch), so the two sit level in a toolbar.
 */
const EppAddButton = ({ onClick, disabled = false, children = "Add New", className = "", ...props }) => (
  <button
    type="button"
    className={`btn btn-primary text-nowrap epp-add-btn ${className}`.trim()}
    onClick={onClick}
    disabled={disabled}
    {...props}
  >
    <i className="ti ti-plus me-1" />
    {children}
  </button>
);

export default EppAddButton;
