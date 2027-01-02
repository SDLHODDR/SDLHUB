import { monthLabel } from "./eppMonthUtils";
import "./eppMonthBar.css";

/*
 * ◀ Dec 2026 ▶  n record(s) - the month filter above a table view.
 *   month  YYYY-MM; onShift(-1 | 1); count: the month's rows (null while loading: hidden)
 */
const EppMonthBar = ({ month, onShift, count = null, noun = "record(s)", disabled = false }) => (
  <div className="epp-po-month">
    <button
      type="button"
      className="btn btn-sm btn-outline-secondary"
      onClick={() => onShift(-1)}
      disabled={disabled}
      title="Previous month"
      aria-label="Previous month"
    >
      <i className="ti ti-chevron-left" />
    </button>
    <b>{monthLabel(month)}</b>
    <button
      type="button"
      className="btn btn-sm btn-outline-secondary"
      onClick={() => onShift(1)}
      disabled={disabled}
      title="Next month"
      aria-label="Next month"
    >
      <i className="ti ti-chevron-right" />
    </button>
    {count != null && (
      <span className="text-muted small ms-2">
        {count} {noun}
      </span>
    )}
  </div>
);

export default EppMonthBar;
