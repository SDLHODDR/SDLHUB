/*
 * Read-only details of a conference booking, shown by ConferenceBookingModal when the
 * booking can no longer be edited (sent, confirmed, rejected, cancelled, or not the
 * user's own). Same summary + progress layout as the Outdoor Duty details
 * (od-summary / od-steps in eportal.css).
 */
import Badge from "../../../shared/components/Badge";

const STATUS = {
  N: { text: "Planned", className: "bg-warning" },
  T: { text: "Confirmation Pending", className: "bg-blue" },
  A: { text: "Confirmed", className: "bg-success" },
  R: { text: "Rejected", className: "bg-danger" },
  X: { text: "Booking Cancelled", className: "bg-secondary" },
  D: { text: "Booking Deleted", className: "bg-danger" },
};

const STEP_ICON = { done: "ti ti-check", wait: "ti ti-clock", bad: "ti ti-x", off: "ti ti-minus" };
const Step = ({ state = "off", title, meta, children, last = false }) => (
  <li className={`od-step is-${state}${last ? " is-last" : ""}`}>
    <span className="od-step-dot" aria-hidden="true">
      <i className={STEP_ICON[state]} />
    </span>
    <div className="od-step-body">
      <div className="od-step-head">
        <span className="od-step-title">{title}</span>
        {meta && <span className="od-step-meta">{meta}</span>}
      </div>
      {children}
    </div>
  </li>
);

const yes = (v) => v === "Y" || v == 1;

const duration = (minutes) => {
  const m = parseInt(minutes || 0, 10);
  if (!m) return "-";
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return [h ? `${h} hr` : "", rest ? `${rest} min` : ""].filter(Boolean).join(" ");
};

const SummaryItem = ({ icon, label, children }) => (
  <div className="od-summary-item">
    <span className="od-summary-label">
      <i className={`${icon} me-1`} />
      {label}
    </span>
    <span className="od-summary-value">{children}</span>
  </div>
);

const ConferenceBookingDetails = ({ booking = {}, divisionLabel = "" }) => {
  const status = booking.STATUS;
  const badge = STATUS[status] || { text: status || "-", className: "bg-light text-dark" };
  const facilities = [
    yes(booking.ROOM_FACL1) && "Tea / Coffee",
    yes(booking.ROOM_FACL2) && "Breakfast",
    yes(booking.ROOM_FACL3) && "Lunch",
  ].filter(Boolean);

  const decided = status === "A" || status === "R";
  const decision = {
    N: { state: "off", title: "Not sent for confirmation" },
    T: { state: "wait", title: "Waiting for the admin to confirm" },
    A: { state: "done", title: "Confirmed by admin" },
    R: { state: "bad", title: "Rejected by admin" },
    X: { state: "off", title: "Booking cancelled" },
    D: { state: "bad", title: "Booking deleted" },
  }[status] || { state: "off", title: "Confirmation" };
  const decidedMeta =
    decided && booking.AUTH_BY_NAME
      ? `${booking.AUTH_BY_NAME}${booking.AUTH_ON_TXT ? ` · ${booking.AUTH_ON_TXT}` : ""}`
      : "";

  return (
    <div className="od-view">
      <div className="od-summary">
        <SummaryItem icon="ti ti-door" label="Room">{booking.ROOM_LABEL || "Not allotted yet"}</SummaryItem>
        <SummaryItem icon="ti ti-calendar" label="Date">{booking.DT || "-"}</SummaryItem>
        <SummaryItem icon="ti ti-clock" label="Time">
          {booking.STARTTIME && booking.ENDTIME ? `${booking.STARTTIME} – ${booking.ENDTIME}` : "-"}
          <span className="text-muted fw-normal ms-1">({duration(booking.BOOK_TIME)})</span>
        </SummaryItem>
      </div>

      <div className="od-view-section">Booking</div>
      <div className="cfr-details">
        <div className="cfr-details-row">
          <span>Status</span>
          <span><Badge text={badge.text} className={badge.className} /></span>
        </div>
        <div className="cfr-details-row">
          <span>Booked By</span>
          <span>{booking.BOOK_BY_NAME || booking.BOOK_BY_EMP || "-"}</span>
        </div>
        <div className="cfr-details-row">
          <span>Division</span>
          <span>{divisionLabel || "-"}</span>
        </div>
        <div className="cfr-details-row">
          <span>Attendees</span>
          <span>{booking.NOOF_ATTD || "-"}</span>
        </div>
        <div className="cfr-details-row">
          <span>Refreshments</span>
          <span>
            {facilities.length
              ? facilities.map((f) => (
                  <span key={f} className="cfr-chip">{f}</span>
                ))
              : "None"}
          </span>
        </div>
        <div className="cfr-details-row">
          <span>Reason</span>
          <span>{booking.REMARKS || "-"}</span>
        </div>
      </div>

      <div className="od-view-section">Progress</div>
      <ol className="od-steps">
        <Step state="done" title="Booking requested" meta={booking.CHG_ON ? `on ${booking.CHG_ON}` : ""} />
        <Step state={decision.state} title={decision.title} meta={decidedMeta} last>
          {decided && booking.AUTH_REMARKS && (
            <div className="od-quote">
              <span className="od-quote-label">{status === "R" ? "Reason" : "Remarks"}</span>
              {booking.AUTH_REMARKS}
            </div>
          )}
          {status === "A" && booking.IS_OVER === "N" && (
            <div className="text-muted small">
              A confirmed booking cannot be changed. To change it, cancel it and book again.
            </div>
          )}
        </Step>
      </ol>
    </div>
  );
};

export default ConferenceBookingDetails;
