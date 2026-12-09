import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/*
 * Conference booking statuses shown on the Conference Room page, with the
 * colours both views use (calendar and room-wise): a soft background, a
 * strong accent for the left edge / dot, and readable text.
 * Rejected / cancelled / deleted bookings don't hold a room and aren't shown.
 */
export const BOOKING_STATUS = {
  A: { label: "Confirmed", short: "Confirmed", bg: "#e6f6ec", accent: "#1f9d55", text: "#14532d" },
  T: { label: "Confirmation Pending", short: "Pending", bg: "#fff3df", accent: "#e8890c", text: "#7a4300" },
  N: { label: "Planned", short: "Planned", bg: "#e8efff", accent: "#3b6fd8", text: "#1e3a8a" },
};

const FALLBACK = { label: "Booked", short: "Booked", bg: "#f1f3f5", accent: "#6b7280", text: "#374151" };

export const statusStyle = (status) => BOOKING_STATUS[status] || FALLBACK;

/* Inline CSS variables for a booking element. */
export const statusVars = (status) => {
  const s = statusStyle(status);
  return { "--bk-bg": s.bg, "--bk-accent": s.accent, "--bk-text": s.text };
};

/* The hover text of a booking. */
export const describeBooking = (b) =>
  [
    `${b.room}  ·  ${b.startTime} – ${b.endTime}`,
    `Booked by: ${b.bookedBy}${b.empCode ? ` (${b.empCode})` : ""}`,
    b.division ? `Division: ${b.division}` : "",
    b.attendees ? `Attendees: ${b.attendees}` : "",
    `Status: ${statusStyle(b.status).label}`,
  ]
    .filter(Boolean)
    .join("\n");

/* The status key shown above both views. */
export const StatusLegend = () => (
  <div className="bk-legend">
    {Object.entries(BOOKING_STATUS).map(([code, s]) => (
      <span key={code} className="bk-legend-item">
        <span className="bk-legend-dot" style={{ background: s.accent }} />
        {s.short}
      </span>
    ))}
  </div>
);

/*
 * Booking hover card (replaces the browser's plain title tooltip).
 *   const tip = useBookingTooltip();
 *   onMouseEnter={(e) => tip.show(e.currentTarget, booking)}  onMouseLeave={tip.hide}
 *   ...render {tip.node}
 * Anchored under the booking (above it when there is no room below), kept
 * inside the window, hidden on scroll.
 */
const TIP_W = 280;

export const useBookingTooltip = () => {
  const [tip, setTip] = useState(null);

  const show = useCallback((el, booking) => {
    if (!el || !booking) return;
    const r = el.getBoundingClientRect();

    // Inside the calendar's "+N more" popup: open beside the popup, so the
    // card does not cover the other bookings listed in it.
    const pop = el.closest(".fc-popover");
    if (pop) {
      const p = pop.getBoundingClientRect();
      const roomRight = window.innerWidth - p.right - 8 >= TIP_W;
      const left = roomRight ? p.right + 8 : Math.max(8, p.left - TIP_W - 8);
      const top = Math.min(Math.max(8, r.top), window.innerHeight - 190);
      setTip({ booking, left, top, above: false });
      return;
    }

    const left = Math.min(Math.max(8, r.left), window.innerWidth - TIP_W - 8);
    const below = window.innerHeight - r.bottom > 190;
    setTip({ booking, left, top: below ? r.bottom + 6 : r.top - 6, above: !below });
  }, []);

  const hide = useCallback(() => setTip(null), []);

  useEffect(() => {
    if (!tip) return undefined;
    window.addEventListener("scroll", hide, true);
    return () => window.removeEventListener("scroll", hide, true);
  }, [tip, hide]);

  const node = tip ? createPortal(<BookingCard {...tip} />, document.body) : null;
  return { show, hide, node };
};

const BookingCard = ({ booking: b, left, top, above }) => {
  const s = statusStyle(b.status);
  return (
    <div
      className="bk-tip"
      role="tooltip"
      style={{ left, top, width: TIP_W, transform: above ? "translateY(-100%)" : "none", "--bk-accent": s.accent }}
    >
      <div className="bk-tip-head">
        <span className="bk-tip-room">{b.room}</span>
        <span className="bk-tip-status" style={{ background: s.bg, color: s.text }}>
          <span className="bk-tip-dot" style={{ background: s.accent }} />
          {s.label}
        </span>
      </div>
      <div className="bk-tip-row"><i className="ti ti-clock" /><b>{b.startTime} – {b.endTime}</b></div>
      <div className="bk-tip-row">
        <i className="ti ti-user" />
        <span>{b.bookedBy}{b.empCode && b.empCode !== b.bookedBy ? <span className="bk-tip-muted"> ({b.empCode})</span> : null}</span>
      </div>
      {b.division && <div className="bk-tip-row"><i className="ti ti-building" /><span>{b.division}</span></div>}
      {b.attendees > 0 && (
        <div className="bk-tip-row"><i className="ti ti-users" /><span>{b.attendees} attendee{b.attendees === 1 ? "" : "s"}</span></div>
      )}
      <style>{`
        .bk-tip {
          position: fixed; z-index: 10000; pointer-events: none; /* above FullCalendar's "+more" popup (9999) */
          background: #fff; color: #374151; border: 1px solid #e5e7eb;
          border-top: 3px solid var(--bk-accent); border-radius: 10px;
          box-shadow: 0 10px 28px rgba(16, 24, 40, .16), 0 2px 6px rgba(16, 24, 40, .08);
          padding: 10px 12px; font-size: 12.5px; line-height: 1.4;
          animation: bk-tip-in .12s ease-out;
        }
        @keyframes bk-tip-in { from { opacity: 0; } to { opacity: 1; } }
        .bk-tip-head {
          display: flex; align-items: center; justify-content: space-between; gap: 8px;
          padding-bottom: 8px; margin-bottom: 6px; border-bottom: 1px solid #f0f1f3;
        }
        .bk-tip-room { font-weight: 700; font-size: 14px; color: #1f2937; }
        .bk-tip-status {
          display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
          font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
        }
        .bk-tip-dot { width: 7px; height: 7px; border-radius: 50%; }
        .bk-tip-row { display: flex; align-items: flex-start; gap: 8px; padding: 2px 0; }
        .bk-tip-row i { color: #9ca3af; font-size: 15px; line-height: 1.25; flex: none; }
        .bk-tip-row b { color: #1f2937; font-variant-numeric: tabular-nums; }
        .bk-tip-muted { color: #6b7280; }
      `}</style>
    </div>
  );
};
