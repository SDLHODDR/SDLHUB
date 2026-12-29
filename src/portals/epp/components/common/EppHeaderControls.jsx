import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import { EppViewToggle } from "./EppRecordsTable";
import "./eppPickerLayout.css";

/*
 * The top-right controls of a transaction page, inside <EppPageHeader>, left to right:
 *   month    { open, onToggle, label, disabled }   the month list button ("Sale orders by month"); open: the list shows
 *   picker   the record picker (360px): SDLReactSelect props { value, options, onChange, placeholder, isDisabled, ... }
 *   children anything else, before the toggle
 *   table    { view, onToggle, disabled }           the table / form toggle (EppViewToggle; view "table" | "form")
 * Each part is optional.
 */
const EppHeaderControls = ({ month, picker, table, children }) => (
  <div className="epp-mst-actions epp-vnd-actions">
    {month && (
      <button
        type="button"
        className={`btn ${month.open ? "btn-secondary" : "btn-primary"} epp-ct-view-btn`}
        onClick={month.onToggle}
        disabled={month.disabled}
        title={month.open ? "Back to the form" : month.label}
        aria-label={month.open ? "Back to the form" : month.label}
      >
        <i className={month.open ? "fas fa-edit" : "ti ti-list"} />
      </button>
    )}
    {picker && (
      <div className="epp-enq-picker">
        <SDLReactSelect {...picker} />
      </div>
    )}
    {children}
    {table && <EppViewToggle view={table.view} onToggle={table.onToggle} disabled={table.disabled} />}
  </div>
);

export default EppHeaderControls;
