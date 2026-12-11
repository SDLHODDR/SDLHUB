import { useEffect, useMemo, useState } from "react";
import { getConferenceSchedule } from "../../services/conferenceService";
import { handleError } from "../../../../shared/services/errorHandler";
import { statusStyle, statusVars, useBookingTooltip } from "./conferenceStatus";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";

/*
 * Conference Room page, "Room-wise" view (like the old ePortal conf_room page):
 * one tab per room; the selected room's week (Mon-Sun) as a grid of half-hour
 * slots, each booking drawn as one block over its time, with the time range and
 * who booked it. Empty = free; click a free slot (today or later) to book.
 */

const DAY_START = 7 * 60;   // 07:00
const DAY_END = 21 * 60;    // 21:00
const SLOT = 30;            // minutes per row
const ROW_PX = 24;          // row height
const ROWS = (DAY_END - DAY_START) / SLOT;

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];


const pad = (n) => String(n).padStart(2, "0");
const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const mondayOf = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return addDays(x, -((x.getDay() + 6) % 7));
};
const minutesOf = (hhmm) => {
  const [h, m] = String(hhmm || "").split(":").map(Number);
  return h * 60 + m;
};
const timeLabel = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/* Side-by-side lanes for bookings that overlap in the same room and day
   (e.g. a pending request over a confirmed one). */
const withLanes = (items) => {
  const sorted = [...items].sort((a, b) => a.from - b.from || a.to - b.to);
  const laneEnds = [];
  sorted.forEach((it) => {
    let lane = laneEnds.findIndex((end) => end <= it.from);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = it.to;
    it.lane = lane;
  });
  sorted.forEach((it) => {
    it.lanes = Math.max(
      ...sorted.filter((o) => o.from < it.to && o.to > it.from).map((o) => o.lane),
    ) + 1;
  });
  return sorted;
};

const ConferenceRoomWeek = ({ onDateClick, refreshKey = 0 }) => {
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [roomId, setRoomId] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loadedKey, setLoadedKey] = useState("");

  const from = toYmd(weekStart);
  const to = toYmd(addDays(weekStart, 7));
  const requestKey = `${from}|${to}|${refreshKey}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;
    const key = `${from}|${to}|${refreshKey}`;

    getConferenceSchedule({ from, to })
      .then((res) => {
        if (!active) return;
        const data = res?.status ? res.data || {} : {};
        setRooms(Array.isArray(data.rooms) ? data.rooms : []);
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
      })
      .catch((err) => {
        if (active) handleError(err, { context: "Load room bookings", fallback: "Unable to load the room bookings." });
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });

    return () => {
      active = false;
    };
  }, [from, to, refreshKey]);

  // The selected room, or the first one until the user picks.
  const room = rooms.find((r) => String(r.id) === String(roomId)) || rooms[0] || null;

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const today = toYmd(new Date());

  // This room's bookings, per day, clipped to the grid hours, in lanes.
  const blocksByDay = useMemo(() => {
    const out = {};
    if (!room) return out;
    days.forEach((d) => {
      const ymd = toYmd(d);
      const items = bookings
        .filter((b) => String(b.roomId) === String(room.id) && String(b.start).slice(0, 10) === ymd)
        .map((b) => ({
          ...b,
          from: Math.max(DAY_START, minutesOf(b.startTime)),
          to: Math.min(DAY_END, Math.max(minutesOf(b.endTime), minutesOf(b.startTime) + SLOT)),
        }))
        .filter((b) => b.to > DAY_START && b.from < DAY_END);
      out[ymd] = withLanes(items);
    });
    return out;
  }, [bookings, room, days]);

  const weekTitle = (() => {
    const end = addDays(weekStart, 6);
    const left = `${pad(weekStart.getDate())} ${MONTHS[weekStart.getMonth()]}`;
    return `${left} – ${pad(end.getDate())} ${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
  })();

  const tip = useBookingTooltip();
  const roomTabs = useMemo(() => rooms.map((r) => ({ key: String(r.id), label: r.label })), [rooms]);

  const handleSlotClick = (day) => {
    if (typeof onDateClick !== "function") return;
    if (toYmd(day) < today) return;
    onDateClick(day);
  };

  return (
    <div className="crw">
      {!rooms.length ? (
        <div className="p-4 text-center text-muted">{loading ? "Loading rooms…" : "No conference rooms found"}</div>
      ) : (
      <SDLTabsComponent
        tabs={roomTabs}
        selectedTab={room ? String(room.id) : ""}
        onTabChange={(key) => { tip.hide(); setRoomId(key); }}
      >
      {/* Week navigation */}
      <div className="crw-bar">
        <div className="crw-nav">
          <button type="button" className="crw-btn" onClick={() => setWeekStart((w) => addDays(w, -7))} aria-label="Previous week">
            <i className="ti ti-chevron-left" />
          </button>
          <button type="button" className="crw-btn" onClick={() => setWeekStart((w) => addDays(w, 7))} aria-label="Next week">
            <i className="ti ti-chevron-right" />
          </button>
          <button type="button" className="crw-btn" onClick={() => setWeekStart(mondayOf(new Date()))}>
            This week
          </button>
          {loading && <span className="spinner-border spinner-border-sm text-secondary ms-1" role="status" />}
        </div>
        <div className="crw-title">{weekTitle}</div>
        <div className="crw-bar-spacer" />
      </div>

      {room && (
        <div className="crw-scroll">
          <div className="crw-grid" style={{ "--rows": ROWS, "--row": `${ROW_PX}px` }}>
            {/* Header row */}
            <div className="crw-corner" />
            {days.map((d, i) => {
              const ymd = toYmd(d);
              return (
                <div key={ymd} className={`crw-dayhead ${ymd === today ? "crw-today" : ""} ${i >= 5 ? "crw-weekend" : ""}`}>
                  <span className="crw-dow">{WEEKDAYS[i]}</span>
                  <span className="crw-date">
                    <span className="crw-daynum">{pad(d.getDate())}</span>
                    <span className="crw-month">{MONTHS[d.getMonth()]}</span>
                  </span>
                </div>
              );
            })}

            {/* Time column */}
            <div className="crw-times">
              {Array.from({ length: ROWS }, (_, r) => (
                <div key={r} className="crw-time">{timeLabel(DAY_START + r * SLOT)}</div>
              ))}
            </div>

            {/* Day columns */}
            {days.map((d, i) => {
              const ymd = toYmd(d);
              const past = ymd < today;
              return (
                <div
                  key={ymd}
                  className={`crw-day ${ymd === today ? "crw-today" : ""} ${past ? "crw-past" : ""} ${i >= 5 ? "crw-weekend" : ""}`}
                  onClick={() => handleSlotClick(d)}
                  title={past ? "" : `Book ${room.label} on ${pad(d.getDate())}-${MONTHS[d.getMonth()]}`}
                >
                  {(blocksByDay[ymd] || []).map((b) => {
                    const top = ((b.from - DAY_START) / SLOT) * ROW_PX;
                    const height = Math.max(((b.to - b.from) / SLOT) * ROW_PX - 2, 18);
                    const width = 100 / b.lanes;
                    return (
                      <div
                        key={b.id}
                        className={`crw-block${b.mine ? " crw-mine" : ""}`}
                        style={{
                          top,
                          height,
                          left: `calc(${b.lane * width}% + 2px)`,
                          width: `calc(${width}% - 4px)`,
                          ...statusVars(b.status),
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onMouseEnter={(e) => tip.show(e.currentTarget, { ...b, room: room.label })}
                        onMouseLeave={tip.hide}
                        title=""
                      >
                        <div className="crw-block-time">{b.startTime} – {b.endTime}</div>
                        {height > 30 && <div className="crw-block-who">{b.mine ? "You" : b.bookedBy}</div>}
                        {height > 54 && b.status !== "A" && (
                          <div className="crw-block-status">{statusStyle(b.status).short}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
      </SDLTabsComponent>
      )}

      {tip.node}

      <style>{`
        .crw .sdl-tab-content { padding-top: 14px; }

        .crw-bar {
          display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
          gap: 8px; margin-bottom: 12px;
        }
        .crw-nav { display: flex; align-items: center; gap: 6px; }
        .crw-btn {
          border: 1px solid #e3e6ea; background: #fff; color: #374151;
          font-size: 13px; font-weight: 600; padding: 5px 12px; border-radius: 6px; line-height: 1.4;
        }
        .crw-btn:hover { background: #f8f9fa; border-color: #d6dae0; }
        .crw-title { font-weight: 700; color: #1f2937; font-size: 1.05rem; text-align: center; }
        @media (max-width: 767px) {
          .crw-bar { grid-template-columns: 1fr; }
          .crw-title { text-align: left; }
        }

        .crw-scroll { overflow-x: auto; border: 1px solid #eef0f3; border-radius: 10px; }
        .crw-grid {
          display: grid; grid-template-columns: 64px repeat(7, minmax(110px, 1fr));
          grid-template-rows: auto calc(var(--rows) * var(--row));
          min-width: 840px;
        }
        .crw-corner, .crw-dayhead {
          position: sticky; top: 0; z-index: 2; background: #f8f9fb;
          border-bottom: 1px solid #eef0f3; padding: 8px 4px; text-align: center;
        }
        .crw-dayhead {
          border-left: 1px solid #eef0f3; display: flex; flex-direction: column;
          align-items: center; gap: 4px; padding: 10px 4px 9px; line-height: 1;
        }
        .crw-dow { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: .8px; font-weight: 600; }
        .crw-date { display: inline-flex; align-items: baseline; gap: 4px; }
        .crw-daynum {
          font-size: 13px; font-weight: 700; color: #1f2937; font-variant-numeric: tabular-nums;
          min-width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center;
          border-radius: 50%;
        }
        .crw-month { font-size: 11.5px; font-weight: 600; color: #6b7280; }
        .crw-dayhead.crw-weekend .crw-daynum { color: #6b7280; }
        .crw-dayhead.crw-today { background: #fff7ed; box-shadow: inset 0 -2px 0 #fe9f43; }
        .crw-dayhead.crw-today .crw-dow, .crw-dayhead.crw-today .crw-month { color: #d9630b; }
        .crw-dayhead.crw-today .crw-daynum { background: #fe9f43; color: #fff; }

        .crw-times { display: grid; grid-template-rows: repeat(var(--rows), var(--row)); background: #fff; }
        .crw-time {
          font-size: 11px; color: #9aa1ab; text-align: right; padding-right: 10px;
          line-height: 1; transform: translateY(-5px); font-variant-numeric: tabular-nums;
        }
        .crw-time:nth-child(odd) { color: #4b5563; font-weight: 600; }
        .crw-time:first-child { transform: none; padding-top: 3px; }

        .crw-day {
          position: relative; border-left: 1px solid #eef0f3; cursor: pointer;
          background-image: repeating-linear-gradient(to bottom,
            #eef0f3 0 1px, transparent 1px var(--row),
            #f6f7f9 var(--row) calc(var(--row) + 1px), transparent calc(var(--row) + 1px) calc(var(--row) * 2));
        }
        .crw-day:hover { background-color: #fffaf3; }
        .crw-day.crw-weekend { background-color: #fbfbfc; }
        .crw-day.crw-today { background-color: #fffaf4; }
        .crw-day.crw-past { cursor: default; background-color: #fcfcfd; }
        .crw-day.crw-past:hover { background-color: #fcfcfd; }

        .crw-block {
          position: absolute; overflow: hidden; cursor: default;
          background: var(--bk-bg); color: var(--bk-text);
          border-left: 3px solid var(--bk-accent); border-radius: 6px;
          padding: 4px 7px; font-size: 11.5px; line-height: 1.3;
          display: flex; flex-direction: column; gap: 1px;
          box-shadow: 0 1px 2px rgba(16, 24, 40, .06);
        }
        .crw-block.crw-mine { box-shadow: inset 0 0 0 1.5px var(--bk-accent); }
        .crw-block.crw-mine .crw-block-who { font-weight: 700; }
        .crw-block:hover { box-shadow: 0 2px 6px rgba(16, 24, 40, .14); z-index: 1; }
        .crw-block-time { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .crw-block-who, .crw-block-status { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .crw-block-status { font-size: 10.5px; font-weight: 600; opacity: .85; }
      `}</style>
    </div>
  );
};

export default ConferenceRoomWeek;
