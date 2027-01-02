/*
 * Dashboard card: the user's last 10 days (latest first), from
 * api/eportal/dashboard/attendanceLast10Days.php.
 * Row fields: date ("03-Dec"), in, out ("HH:MM:SS" or "--:--"),
 * workingHrs ("HH:MM", e.g. "09:10", or "Day Off"), onDesk, offDesk, terrace ("HH:MM"),
 * leaveType ("--", "CL(1.0)", a holiday name, or SATURDAY / SUNDAY),
 * late, early, extra ("HH:MM:SS" or null), tour ("T" approved / "R" requested / ""),
 * leaveDays (0.5 = half-day leave), status (P A L W H U, T tour) + description: same rules as Daily Attendance Info.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const isEmptyTime = (t) => !t || t.startsWith("--");

// "03-Dec" -> Date. The rows carry no year: a month later than this one is last year's.
const parseRowDate = (label) => {
  const [day, mon] = String(label || "").split("-");
  const month = MONTHS.indexOf(mon);
  if (month < 0 || !Number(day)) return null;
  const now = new Date();
  const year = month > now.getMonth() ? now.getFullYear() - 1 : now.getFullYear();
  return new Date(year, month, Number(day));
};

const isSameDay = (a, b) =>
  a && b &&
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

// What the Leave column holds: a leave code, a weekly off, a holiday, or nothing.
const leaveKind = (value) => {
  if (!value || value === "--") return null;
  if (/^(SATURDAY|SUNDAY)$/i.test(value)) return "off";
  if (/^\w+\(\d/.test(value)) return "leave";
  return "holiday";
};

const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const LeaveBadge = ({ value }) => {
  const kind = leaveKind(value);
  if (!kind) return <span className="l10-muted">—</span>;
  if (kind === "off") return <span className="l10-badge l10-off">{titleCase(value)}</span>;
  if (kind === "leave") return <span className="l10-badge l10-leave">{value}</span>;
  return (
    <span className="l10-badge l10-holiday" title={value}>
      <i className="ti ti-confetti" /> {titleCase(value)}
    </span>
  );
};

const HoursPill = ({ row, isToday }) => {
  const hm = /^(\d+):(\d{2})$/.exec(row.workingHrs || "");
  if (hm && (Number(hm[1]) || Number(hm[2]))) {
    return <span className="l10-pill l10-hours">{Number(hm[1])}h {hm[2]}m</span>;
  }
  // Today's punches reach the register only after the day is processed.
  if (isToday) return <span className="l10-pill l10-progress">In progress</span>;
  return <span className="l10-pill l10-dayoff">Day off</span>;
};

const Time = ({ value, type }) =>
  isEmptyTime(value) ? (
    <span className="l10-muted">--:--</span>
  ) : (
    <span className="l10-time">
      <i className={`ti ${type === "in" ? "ti-arrow-down-right l10-in" : "ti-arrow-up-right l10-out"}`} />
      {value.slice(0, 5)}
    </span>
  );

// Late / Early / Extra ("HH:MM:SS" or null), coloured as on Daily Attendance Info.
const Gap = ({ value, tone }) =>
  value ? <span className={`l10-gap l10-${tone}`}>{value}</span> : <span className="l10-muted">—</span>;

const Tour = ({ value }) => {
  if (value === "T") return <span className="l10-badge l10-tour" title="Tour approved">Tour</span>;
  if (value === "R") return <span className="l10-badge l10-tour-req" title="Tour requested, not yet approved">Requested</span>;
  return <span className="l10-muted">—</span>;
};

// Status dot + text, as the Description column of Daily Attendance Info.
const STATUS_TONE = { P: "present", T: "present", A: "absent", L: "leave", W: "weekly", H: "weekly", U: "upcoming" };
const StatusBadge = ({ row, isToday }) => {
  if (!row.status) return <span className="l10-muted">—</span>;
  // Today's punches reach the register only after the day is processed: not "Absent" yet.
  if (row.status === "I" || (isToday && row.status === "A")) return <span className="l10-status l10-st-upcoming"><i />In progress</span>;
  const text = `${row.description || ""}${row.leaveDays === 0.5 ? " (Half Day)" : ""}`;
  return (
    <span className={`l10-status l10-st-${STATUS_TONE[row.status] || "upcoming"}`} title={text}>
      <i />
      {row.status === "W" || row.status === "H" ? titleCase(text) : text}
    </span>
  );
};

const Duration = ({ value }) =>
  !value || value === "00:00" ? <span className="l10-muted">00:00</span> : <span>{value}</span>;

const Last10DaysAttendance = ({ data = [] }) => {
  const rows = Array.isArray(data) ? data : [];
  const today = new Date();

  return (
    <div className="card shadow-sm border-0 h-100 l10-card">
      <div className="card-header d-flex align-items-center justify-content-between">
        <h6 className="mb-0 fw-semibold d-flex align-items-center gap-2">
          <span className="l10-icon"><i className="ti ti-calendar-time" /></span>
          Last 10 Days Attendance
        </h6>
        <div className="l10-legend d-none d-md-flex">
          <span><i className="ti ti-arrow-down-right l10-in" /> In</span>
          <span><i className="ti ti-arrow-up-right l10-out" /> Out</span>
        </div>
      </div>

      <div className="card-body">
        {/* Scroll here, not on .card-body: the theme pads every card body
            (12px !important) and a sticky header stops at that padding. */}
        <div className="l10-scroll">
        <table className="table table-sm mb-0 l10-table">
          {/* Even column widths: Date a little wider, Leave / Holiday for its badge. */}
          {/* Same columns as Daily Attendance Info. */}
          <colgroup>
            <col style={{ width: "120px" }} />
            <col style={{ width: "72px" }} />
            <col style={{ width: "72px" }} />
            <col style={{ width: "84px" }} />
            <col style={{ width: "84px" }} />
            <col style={{ width: "130px" }} />
            <col style={{ width: "92px" }} />
            <col style={{ width: "128px" }} />
            <col style={{ width: "78px" }} />
            <col style={{ width: "78px" }} />
            <col style={{ width: "78px" }} />
            <col style={{ width: "84px" }} />
            <col style={{ width: "146px" }} />
          </colgroup>
          <thead>
            <tr>
              <th>Date</th>
              <th>In</th>
              <th>Out</th>
              <th>Late</th>
              <th>Early</th>
              <th>Leave / Holiday</th>
              <th>Tour</th>
              <th>Working Hours</th>
              <th>On Desk</th>
              <th>Off Desk</th>
              <th>Terrace</th>
              <th>Extra</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            {rows.length > 0 ? (
              rows.map((row, index) => {
                const date = parseRowDate(row.date);
                const isToday = isSameDay(date, today);
                const kind = leaveKind(row.leaveType);

                return (
                  <tr
                    key={row.date ?? index}
                    className={[isToday && "l10-today", kind === "off" && "l10-weekend"]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <td>
                      <div className="l10-date">
                        <span className="l10-day">{row.date?.split("-")[0] ?? "--"}</span>
                        <span className="l10-sub">
                          {row.date?.split("-")[1] ?? ""}
                          {date && ` · ${WEEKDAYS[date.getDay()]}`}
                        </span>
                        {isToday && <span className="l10-today-tag">Today</span>}
                      </div>
                    </td>
                    <td><Time value={row.in} type="in" /></td>
                    <td><Time value={row.out} type="out" /></td>
                    <td><Gap value={row.late} tone="late" /></td>
                    <td><Gap value={row.early} tone="late" /></td>
                    <td><LeaveBadge value={row.leaveType} /></td>
                    <td><Tour value={row.tour} /></td>
                    <td><HoursPill row={row} isToday={isToday} /></td>
                    <td><Duration value={row.onDesk} /></td>
                    <td><Duration value={row.offDesk} /></td>
                    <td><Duration value={row.terrace} /></td>
                    <td><Gap value={row.extra} tone="extra" /></td>
                    <td><StatusBadge row={row} isToday={isToday} /></td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={13} className="text-center py-4 l10-muted">
                  <i className="ti ti-calendar-off d-block fs-4 mb-1" />
                  No attendance data available
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      <style>{`
        .l10-card .card-header { background: #fff; border-bottom: 1px solid #eef0f2; }
        .l10-icon {
          display: inline-flex; align-items: center; justify-content: center;
          width: 28px; height: 28px; border-radius: 8px;
          background: #fff1e3; color: #fe9f43; font-size: 16px;
        }
        .l10-legend { gap: 14px; font-size: 11.5px; color: #4D555E; }
        .l10-legend span { display: inline-flex; align-items: center; gap: 4px; }

        .l10-card .card-body { padding: 0 !important; }
        .l10-scroll { max-height: 380px; overflow: auto; }
        /* 13 columns: fills the card, scrolls sideways when the card is narrower. */
        .l10-table { font-size: 13px; border-collapse: separate; border-spacing: 0; table-layout: fixed; width: 100%; min-width: 1180px; }
        .l10-table td { font-variant-numeric: tabular-nums; }
        /* Header: centred labels on a light band (Date stays left, like its values). */
        .l10-card .l10-table thead th {
          position: sticky; top: 0; z-index: 3;
          background: #f6f7f9; color: #374151;
          font-size: 12.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px;
          padding: 12px 10px !important; border-bottom: 1px solid #e5e7eb; white-space: nowrap;
          text-align: center;
        }
        .l10-card .l10-table tbody td {
          padding: 10px 10px !important; vertical-align: middle;
          border-color: #f1f3f5; color: #343a40; white-space: nowrap;
          text-align: center;
        }
        /* Date column: left-aligned, clear of the card edge; last column clear of the right edge. */
        .l10-card .l10-table thead th:first-child,
        .l10-card .l10-table tbody td:first-child { text-align: left; padding-left: 20px !important; }
        .l10-card .l10-table thead th:last-child,
        .l10-card .l10-table tbody td:last-child { padding-right: 20px !important; }
        .l10-card .l10-table tbody td[colspan] { text-align: center; padding-left: 10px !important; }
        .l10-table tbody tr:hover td { background-color: #fff8f1; }
        .l10-table tbody tr.l10-weekend td { background-color: #fafafa; }
        .l10-table tbody tr.l10-today td { background-color: #fff6ed; }
        .l10-table tbody tr.l10-today td:first-child { box-shadow: inset 3px 0 0 #fe9f43; }

        .l10-date { display: flex; align-items: baseline; gap: 6px; }
        .l10-day { font-weight: 700; font-size: 15px; color: #1e293b; min-width: 20px; }
        .l10-sub { font-size: 11.5px; color: #4D555E; }
        .l10-today-tag {
          font-size: 10px; font-weight: 700; color: #fff; background: #fe9f43;
          border-radius: 10px; padding: 1px 7px; margin-left: 2px;
        }

        .l10-time { display: inline-flex; align-items: center; justify-content: center; gap: 3px; font-variant-numeric: tabular-nums; }
        .l10-in { color: #1f9d55; }
        .l10-out { color: #e03b4b; }
        .l10-muted { color: #8A939C; }

        .l10-pill {
          display: inline-block; border-radius: 12px; padding: 2px 10px;
          font-size: 11.5px; font-weight: 600;
        }
        .l10-hours { background: #e7f6ed; color: #1f7a45; font-size: 13.5px; font-weight: 700; padding: 3px 11px; }
        .l10-dayoff { background: #f1f3f5; color: #5F6770; }
        .l10-progress { background: #e7f1ff; color: #1c64d9; }


        .l10-badge {
          display: inline-flex; align-items: center; gap: 4px;
          border-radius: 6px; padding: 2px 8px; font-size: 11.5px; font-weight: 600;
          max-width: 180px; overflow: hidden; text-overflow: ellipsis;
        }
        .l10-off { background: #f1f3f5; color: #4D555E; }
        .l10-leave { background: #fff1e3; color: #d9630b; }
        .l10-holiday { background: #efeafd; color: #6f42c1; }
        .l10-tour { background: #e7f1ff; color: #1c64d9; }
        .l10-tour-req { background: #fff6db; color: #9a6700; }

        .l10-gap { font-variant-numeric: tabular-nums; font-weight: 600; }
        .l10-late { color: #c2570c; }
        .l10-extra { color: #1f7a45; }

        .l10-status {
          display: inline-flex; align-items: center; gap: 5px;
          border-radius: 12px; padding: 2px 9px; font-size: 11.5px; font-weight: 600;
          max-width: 100%; overflow: hidden; text-overflow: ellipsis;
        }
        .l10-status i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; }
        .l10-st-present  { background: #e7f6ed; color: #1f7a45; }
        .l10-st-absent   { background: #fdecec; color: #c0271b; }
        .l10-st-leave    { background: #fff1e3; color: #d9630b; }
        .l10-st-weekly   { background: #efeafd; color: #6f42c1; }
        .l10-st-upcoming { background: #f1f3f5; color: #5F6770; }
      `}</style>
    </div>
  );
};

export default Last10DaysAttendance;
