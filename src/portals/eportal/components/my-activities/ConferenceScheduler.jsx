import { useCallback, useEffect, useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import { getConferenceSchedule } from "../../services/conferenceService";
import { handleError } from "../../../../shared/services/errorHandler";
import { StatusLegend, statusVars, useBookingTooltip } from "./conferenceStatus";
import ConferenceRoomWeek from "./ConferenceRoomWeek";

/*
 * Conference Room page: bookings of EVERY room (not just the user's own), so
 * people can see when a room is free. Two views:
 *  - All rooms calendar: Month / Week / Day.
 *  - Room-wise: one room's week as a table (ConferenceRoomWeek).
 * Bookings are coloured by status (Confirmed / Pending / Planned, see
 * conferenceStatus.jsx). Hover a booking for its details; click a day or slot
 * (today or later) to book on that date.
 *
 * Data: getConferenceSchedule(from, to) for the range on screen, reloaded on
 * navigation and when `refreshKey` changes (after a save).
 */

const toYmd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const ConferenceScheduler = ({ onDateClick, refreshKey = 0 }) => {
  const [range, setRange] = useState(null); // { from, to } "YYYY-MM-DD"
  const [bookings, setBookings] = useState([]);
  // Which request finished last; loading = the current one hasn't yet.
  const [loadedKey, setLoadedKey] = useState("");
  // "calendar" = Month / Week / Day of all rooms; "room" = one room's week table.
  const [view, setView] = useState("calendar");
  const tip = useBookingTooltip();

  const requestKey = range ? `${range.from}|${range.to}|${refreshKey}` : "";
  const loading = Boolean(requestKey) && loadedKey !== requestKey;

  /* ---------- Load the visible range ---------- */

  useEffect(() => {
    if (!range) return undefined;
    let active = true;
    const key = `${range.from}|${range.to}|${refreshKey}`;

    getConferenceSchedule(range)
      .then((res) => {
        if (!active) return;
        const data = res?.status ? res.data || {} : {};
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
      })
      .catch((err) => {
        if (active) {
          handleError(err, { context: "Load conference schedule", fallback: "Unable to load the conference schedule." });
        }
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });

    return () => {
      active = false;
    };
  }, [range, refreshKey]);

  const handleDatesSet = useCallback((info) => {
    const from = toYmd(info.start);
    const to = toYmd(info.end);
    setRange((prev) => (prev?.from === from && prev?.to === to ? prev : { from, to }));
  }, []);

  /* ---------- Events ---------- */

  const events = useMemo(
    () =>
      bookings.map((b) => ({
        id: String(b.id),
        start: b.start,
        end: b.end,
        classNames: b.mine ? ["bk-event", "bk-event-mine"] : ["bk-event"],
        mineOrder: b.mine ? 0 : 1, // my bookings first in a day, so the "+more" never hides them
        backgroundColor: "transparent",
        borderColor: "transparent",
        textColor: "inherit",
        extendedProps: b,
      })),
    [bookings],
  );

  const renderEvent = (arg) => {
    const b = arg.event.extendedProps;
    const type = arg.view.type;

    // Month: one line. Week: a small card per booking. Day: a bar in the time grid.
    // Anything not shown here is in the hover card.
    if (type === "dayGridMonth") {
      return (
        <div className={`bk-pill bk-pill-month${b.mine ? " bk-mine" : ""}`} style={statusVars(b.status)}>
          <span className="bk-pill-time">{b.startTime}</span>
          <span className="bk-pill-room">{b.room}</span>
          <span className="bk-pill-who">{b.mine ? "You" : b.bookedBy}</span>
        </div>
      );
    }
    if (type === "dayGridWeek") {
      return (
        <div className={`bk-pill bk-pill-week${b.mine ? " bk-mine" : ""}`} style={statusVars(b.status)}>
          <span className="bk-pill-room">{b.room}</span>
          <span className="bk-pill-time">{b.startTime} – {b.endTime}</span>
        </div>
      );
    }
    return (
      <div className={`bk-pill bk-pill-grid${b.mine ? " bk-mine" : ""}`} style={statusVars(b.status)}>
        <span className="bk-pill-room">{b.room}</span>
        <span className="bk-pill-time">{b.startTime} – {b.endTime}</span>
        <span className="bk-pill-who">{b.mine ? "You" : b.bookedBy}</span>
      </div>
    );
  };

  const handleDateClick = (info) => {
    if (typeof onDateClick !== "function") return;
    if (info.date < startOfToday()) return; // no bookings in the past
    onDateClick(info.date);
  };

  return (
    <div className="bk-panel">
      {/* View switch + status key */}
      <div className="bk-toolbar">
        <div className="bk-switch" role="tablist" aria-label="Booking view">
          <button
            type="button"
            role="tab"
            aria-selected={view === "calendar"}
            className={view === "calendar" ? "active" : ""}
            onClick={() => { tip.hide(); setView("calendar"); }}
          >
            <i className="ti ti-calendar-month" /> All rooms
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "room"}
            className={view === "room" ? "active" : ""}
            onClick={() => { tip.hide(); setView("room"); }}
          >
            <i className="ti ti-layout-columns" /> Room-wise
          </button>
        </div>

        <div className="d-flex align-items-center gap-2">
          {view === "calendar" && loading && (
            <span className="spinner-border spinner-border-sm text-secondary" role="status" />
          )}
          <StatusLegend />
          <span className="bk-legend bk-legend-mine">
            <span className="bk-legend-item"><span className="bk-legend-mine-box" />My booking</span>
          </span>
        </div>
      </div>

      {view === "room" ? (
        <ConferenceRoomWeek onDateClick={onDateClick} refreshKey={refreshKey} />
      ) : (
        <div className="bk-calendar">
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "dayGridMonth,dayGridWeek,timeGridDay",
            }}
            buttonText={{ today: "Today", month: "Month", week: "Week", day: "Day" }}
            height="auto"
            fixedWeekCount={false}
            events={events}
            datesSet={handleDatesSet}
            eventContent={renderEvent}
            eventMouseEnter={(info) => tip.show(info.el, info.event.extendedProps)}
            eventMouseLeave={tip.hide}
            eventWillUnmount={tip.hide}
            dateClick={handleDateClick}
            views={{
              dayGridMonth: { dayMaxEvents: 2 },
              dayGridWeek: { dayMaxEvents: false, dayHeaderFormat: { weekday: "short", day: "2-digit", month: "short" } },
            }}
            moreLinkText={(n) => `+${n} more`}
            allDaySlot={false}
            slotMinTime="08:00:00"
            slotMaxTime="21:00:00"
            slotDuration="00:30:00"
            slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
            eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
            nowIndicator
            slotEventOverlap={false}
            eventOrder="mineOrder,start,room"
          />
        </div>
      )}

      {tip.node}

      <style>{`
        /* ---------- Panel, switch, legend (shared with the room-wise view) ---------- */
        .bk-panel {
          background: #fff; border: 1px solid #eceef1; border-radius: 12px;
          padding: 14px 16px 16px; box-shadow: 0 1px 2px rgba(16, 24, 40, .04);
        }
        .bk-toolbar {
          display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
          gap: 10px; margin-bottom: 14px;
        }
        .bk-switch {
          display: inline-flex; padding: 3px; gap: 2px;
          background: #f2f4f7; border-radius: 10px;
        }
        .bk-switch button {
          border: 0; background: transparent; color: #4b5563;
          font-size: 13px; font-weight: 600; padding: 6px 14px; border-radius: 8px;
          display: inline-flex; align-items: center; gap: 6px; transition: background .15s, color .15s;
        }
        .bk-switch button:hover { color: #1f2937; }
        .bk-switch button.active {
          background: #fff; color: #d9630b; box-shadow: 0 1px 3px rgba(16, 24, 40, .12);
        }
        .bk-legend { display: inline-flex; gap: 14px; font-size: 12.5px; color: #4b5563; }
        .bk-legend-item { display: inline-flex; align-items: center; gap: 6px; }
        .bk-legend-dot { width: 9px; height: 9px; border-radius: 50%; }

        /* ---------- Booking pill (status colours from conferenceStatus) ---------- */
        .bk-pill {
          background: var(--bk-bg); color: var(--bk-text);
          border-left: 3px solid var(--bk-accent); border-radius: 5px;
          font-size: 11.5px; line-height: 1.35; overflow: hidden; width: 100%;
        }
        .bk-pill-room { font-weight: 700; }
        /* my own bookings: outlined in the status colour, name shown as "You" */
        .bk-pill.bk-mine { box-shadow: inset 0 0 0 1.5px var(--bk-accent); border-left-width: 4px; }
        .bk-pill.bk-mine .bk-pill-who { font-weight: 700; opacity: 1; }
        .bk-legend-mine-box {
          width: 14px; height: 10px; border-radius: 3px; background: #fff;
          box-shadow: inset 0 0 0 1.5px #6b7280; border-left: 3px solid #6b7280;
        }
        .bk-pill-time { font-variant-numeric: tabular-nums; }
        .bk-pill-who { opacity: .85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .bk-pill-month { display: flex; gap: 5px; align-items: center; padding: 2px 6px; white-space: nowrap; }
        .bk-pill-month .bk-pill-time { font-weight: 600; }
        .bk-pill-week {
          display: flex; flex-direction: column; gap: 1px; padding: 5px 8px; border-radius: 6px;
        }
        .bk-pill-week > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .bk-pill-week .bk-pill-room { font-size: 12px; }
        .bk-pill-week .bk-pill-time { font-size: 11px; opacity: .9; }
        .bk-pill-grid {
          display: flex; flex-wrap: wrap; align-content: flex-start; column-gap: 8px;
          height: 100%; padding: 3px 7px; font-size: 11.5px; overflow: hidden;
        }
        .bk-pill-grid > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }

        /* ---------- FullCalendar look ---------- */
        .bk-calendar .fc { --fc-border-color: #eef0f3; --fc-today-bg-color: #fff7ed; --fc-now-indicator-color: #e8890c; }
        .bk-calendar .fc .fc-toolbar.fc-header-toolbar { margin-bottom: 12px; }
        .bk-calendar .fc .fc-toolbar-title { font-size: 1.1rem; font-weight: 700; color: #1f2937; }
        .bk-calendar .fc .fc-button {
          background: #fff; border: 1px solid #e3e6ea; color: #374151; box-shadow: none;
          font-size: 13px; font-weight: 600; padding: 5px 12px; text-transform: none;
        }
        .bk-calendar .fc .fc-button:hover { background: #f8f9fa; color: #1f2937; border-color: #d6dae0; }
        .bk-calendar .fc .fc-button:focus { box-shadow: 0 0 0 2px rgba(254, 159, 67, .35); }
        .bk-calendar .fc .fc-button-primary:not(:disabled).fc-button-active,
        .bk-calendar .fc .fc-button-primary:not(:disabled):active {
          background: #fe9f43; border-color: #fe9f43; color: #fff;
        }
        .bk-calendar .fc .fc-button-primary:disabled { opacity: .55; }
        .bk-calendar .fc .fc-scrollgrid { border-radius: 10px; overflow: hidden; }
        .bk-calendar .fc .fc-col-header-cell { background: #f8f9fb; }
        .bk-calendar .fc .fc-col-header-cell-cushion {
          color: #4b5563; font-weight: 600; font-size: 12px; text-transform: uppercase;
          letter-spacing: .4px; padding: 8px 4px; text-decoration: none;
        }
        .bk-calendar .fc .fc-daygrid-day-number { color: #374151; font-size: 12.5px; font-weight: 600; text-decoration: none; padding: 6px 8px; }
        .bk-calendar .fc .fc-day-other .fc-daygrid-day-number { color: #b8bec7; }
        .bk-calendar .fc .fc-day-today .fc-daygrid-day-number {
          background: #fe9f43; color: #fff; border-radius: 50%; width: 24px; height: 24px;
          display: inline-flex; align-items: center; justify-content: center; padding: 0; margin: 4px;
        }
        .bk-calendar .fc .fc-daygrid-day.fc-day-past:not(.fc-day-today) { background: #fcfcfd; }
        .bk-calendar .fc .fc-daygrid-day:not(.fc-day-past):hover,
        .bk-calendar .fc .fc-timegrid-slot-lane:hover { background: #fffaf3; cursor: pointer; }
        .bk-calendar .fc .fc-daygrid-event { margin: 2px 4px 0; border: 0; background: transparent; }
        /* Month: every day cell the same size, with or without bookings (2 bookings + "+N more" fit). */
        .bk-calendar .fc .fc-dayGridMonth-view .fc-scrollgrid-sync-table { table-layout: fixed; width: 100%; }
        .bk-calendar .fc .fc-dayGridMonth-view .fc-daygrid-day-frame { height: 118px; min-height: 118px; overflow: hidden; }
        .bk-calendar .fc .fc-dayGridWeek-view .fc-daygrid-event { margin: 0 6px 6px; }
        .bk-calendar .fc .fc-dayGridWeek-view .fc-daygrid-day-frame { min-height: 340px; padding-top: 2px; }
        .bk-calendar .fc .fc-dayGridWeek-view .fc-daygrid-day-top { display: none; }
        .bk-calendar .fc .fc-dayGridWeek-view .fc-daygrid-day-events { margin-top: 6px; }
        .bk-calendar .fc .fc-daygrid-event:hover { background: transparent; filter: brightness(.97); }
        .bk-calendar .fc .fc-timegrid-event { border: 0; box-shadow: none; background: transparent; }
        .bk-calendar .fc .fc-timegrid-event .fc-event-main { padding: 0; }
        .bk-calendar .fc .fc-timegrid-slot { height: 26px; }
        .bk-calendar .fc .fc-timegrid-slot-label-cushion { font-size: 11.5px; color: #4b5563; font-variant-numeric: tabular-nums; }
        .bk-calendar .fc .fc-more-link { font-size: 11.5px; font-weight: 600; color: #d9630b; margin-left: 6px; }
      `}</style>
    </div>
  );
};

export default ConferenceScheduler;
