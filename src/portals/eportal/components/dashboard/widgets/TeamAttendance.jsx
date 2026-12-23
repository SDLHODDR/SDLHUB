import { useEffect, useState } from "react";
import { getTeamAttendance } from "../../../services/dashboardService";
import { getErrorMessage, isCancelledError } from "../../../../../shared/services/errorHandler";

/*
 * Monthly Attendance Summary of the manager's team (old ePortal dashboard card "teamattd").
 * One row per team member, one column per day; previous, current and next month.
 */

const LEGEND = [
  { status: "P", label: "Present" },
  { status: "H", label: "Holiday" },
  { status: "WO", label: "Weekly off" },
  // Any leave type (PL, CL, SL ...): shown as a plain peach box, the code appears in the grid.
  { status: "LEAVE", label: "Leave", hideCode: true },
];

const statusClass = (status) => {
  if (!status) return "ta-empty";
  if (status === "P") return "ta-P";
  if (status === "H") return "ta-H";
  if (status === "WO") return "ta-WO";
  if (status === "A") return "ta-A";
  return "ta-leave";
};

const statusTitle = (status) => {
  if (!status) return "No record";
  if (status === "P") return "Present";
  if (status === "H") return "Holiday";
  if (status === "WO") return "Weekly off";
  if (status === "A") return "Absent";
  return `Leave (${status})`;
};

/* One day as a soft tile: a dot for present, stripes for weekly off,
   an icon for a holiday and the leave code for a leave. */
const DayTile = ({ status, hideCode = false }) => (
  <span className={`ta-tile ${statusClass(status)}`} title={hideCode ? "Leave" : statusTitle(status)}>
    {status === "P" && <span className="ta-dot" />}
    {status === "H" && <i className="ti ti-confetti" />}
    {status === "A" && "A"}
    {!hideCode && status && !["P", "H", "WO", "A"].includes(status) && status}
  </span>
);

const TeamAttendance = () => {
  const [month, setMonth] = useState(""); // "" = current month
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    getTeamAttendance(month)
      .then((res) => {
        if (!active) return;
        if (res?.status) {
          // A reply without the expected lists must not break the whole dashboard.
          const d = res.data && typeof res.data === "object" && !Array.isArray(res.data) ? res.data : {};
          setData({ ...d, employees: Array.isArray(d.employees) ? d.employees : [], days: Array.isArray(d.days) ? d.days : [] });
          setError("");
        } else {
          setError(res?.message || "Unable to load the team attendance.");
        }
      })
      .catch((err) => {
        if (active && !isCancelledError(err)) {
          setError(getErrorMessage(err, "Unable to load the team attendance."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month]);

  const goTo = (offset) => {
    if (!data?.month) return;
    const [y, m] = data.month.split("-").map(Number);
    const d = new Date(y, m - 1 + offset, 1);
    setLoading(true);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const todayDay =
    data?.today && data.today.startsWith(data.month) ? Number(data.today.slice(8, 10)) : 0;

  const totals = (status) => {
    let present = 0;
    let leave = 0;
    Object.values(status || {}).forEach((s) => {
      if (s === "P") present += 1;
      else if (s && s !== "H" && s !== "WO") leave += 1;
    });
    return { present, leave };
  };

  return (
    <div className="card shadow-sm border-0 mb-0 team-attd">
      {/* Header */}
      <div className="card-header bg-white d-flex flex-wrap align-items-center gap-3">
        <h6 className="fw-semibold mb-0 me-auto">
          <i className="ti ti-users-group me-1 text-primary" />
          Monthly Attendance Summary
        </h6>

        <div className="ta-legend d-none d-md-flex">
          {LEGEND.map((l) => (
            <span key={l.status} className="ta-legend-item">
              <DayTile status={l.status} hideCode={l.hideCode} />
              {l.label}
            </span>
          ))}
        </div>

        <div className="ta-nav">
          <button
            type="button"
            className="btn btn-sm btn-light"
            onClick={() => goTo(-1)}
            disabled={loading || !data?.canPrev}
            aria-label="Previous month"
          >
            <i className="ti ti-chevron-left" />
          </button>
          <span className="ta-month">{data?.label || " "}</span>
          <button
            type="button"
            className="btn btn-sm btn-light"
            onClick={() => goTo(1)}
            disabled={loading || !data?.canNext}
            aria-label="Next month"
          >
            <i className="ti ti-chevron-right" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="card-body p-0">
        {error ? (
          <div className="text-center text-danger small py-4">{error}</div>
        ) : !data ? (
          <div className="text-center py-4">
            <span className="spinner-border spinner-border-sm text-primary" role="status" />
          </div>
        ) : data.employees.length === 0 ? (
          <div className="text-center text-muted small py-4">No team members found.</div>
        ) : (
          <div className={`ta-scroll ${loading ? "ta-loading" : ""}`}>
            <table className="ta-table">
              <thead>
                <tr>
                  <th className="ta-name">Name</th>
                  {data.days.map((d) => (
                    <th
                      key={d.day}
                      className={`ta-day ${d.dow === "SUN" ? "ta-sun" : ""} ${d.day === todayDay ? "ta-today" : ""}`}
                    >
                      <span className="ta-day-num">{d.day}</span>
                      <span className="ta-day-dow">{d.dow}</span>
                    </th>
                  ))}
                  <th className="ta-total" title="Days present">P</th>
                  <th className="ta-total" title="Days on leave">L</th>
                </tr>
              </thead>
              <tbody>
                {data.employees.map((emp) => {
                  const t = totals(emp.status);
                  return (
                    <tr key={emp.code}>
                      <td className="ta-name" title={`${emp.name} (${emp.code})`}>
                        {emp.name}
                      </td>
                      {data.days.map((d) => {
                        const s = emp.status?.[d.day] || "";
                        return (
                          <td
                            key={d.day}
                            className={`ta-cell ${d.dow === "SUN" ? "ta-sun" : ""} ${d.day === todayDay ? "ta-today" : ""}`}
                          >
                            <DayTile status={s} />
                          </td>
                        );
                      })}
                      <td className="ta-total">{t.present}</td>
                      <td className="ta-total">{t.leave}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <style>{`
        .team-attd .card-header { padding: 12px 16px; }

        .ta-nav { display: flex; align-items: center; gap: 6px; }
        .ta-month { min-width: 130px; text-align: center; font-weight: 600; font-size: 14px; }

        .ta-legend { gap: 12px; align-items: center; font-size: 12px; color: #6c757d; }
        .ta-legend-item { display: inline-flex; align-items: center; gap: 4px; }

        .ta-scroll {
          max-height: 420px;
          overflow: auto;
          transition: opacity 0.2s ease;
        }
        .ta-scroll.ta-loading { opacity: 0.5; pointer-events: none; }

        .ta-table {
          border-collapse: separate;
          border-spacing: 0;
          width: 100%;
          font-size: 13px;
        }

        .ta-table th, .ta-table td {
          padding: 6px 3px;
          text-align: center;
          border-bottom: 1px solid #f0f0f0;
          white-space: nowrap;
        }

        .ta-table thead th {
          position: sticky;
          top: 0;
          z-index: 2;
          background: #f8f9fa;
          border-bottom: 1px solid #e5e7eb;
        }

        /* Name column stays visible while scrolling sideways */
        .ta-table .ta-name {
          position: sticky;
          left: 0;
          z-index: 1;
          background: #fff;
          text-align: left;
          padding-left: 16px;
          min-width: 170px;
          max-width: 200px;
          overflow: hidden;
          text-overflow: ellipsis;
          font-weight: 500;
          color: #1e293b;
          box-shadow: 1px 0 0 #eef0f2;
        }
        .ta-table thead .ta-name { z-index: 3; background: #f8f9fa; }
        .ta-table tbody tr:nth-child(even) td { background-color: #fcfcfd; }
        .ta-table tbody tr:hover td { background-color: #fff8f1; }

        .ta-day { min-width: 40px; line-height: 1.05; }
        .ta-day-num { display: block; font-weight: 700; color: #212529; font-size: 12.5px; }
        .ta-day-dow { display: block; font-size: 10px; color: #6c757d; letter-spacing: 0.3px; }

        .ta-table .ta-sun { background-color: #fafafa; }
        .ta-table thead .ta-today { background: #fe9f43; }
        .ta-table thead .ta-today .ta-day-num,
        .ta-table thead .ta-today .ta-day-dow { color: #fff; }
        .ta-table tbody td.ta-today { background-color: #fff6ed !important; }

        .ta-total { min-width: 34px; font-weight: 600; color: #495057; }
        .ta-table thead .ta-total { color: #495057; }

        /* DAY TILES */
        .ta-tile {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 30px;
          height: 26px;
          border-radius: 7px;
          font-size: 10px;
          font-weight: 700;
          line-height: 1;
          text-align: center;
          vertical-align: middle;
          border: 1px solid transparent;
        }

        .ta-empty {
          background: #fff;
          border-color: #eef0f3;
        }

        .ta-P {
          background: #e7f6ed;
          border-color: #c9ead6;
        }
        .ta-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #1f9d55;
          box-shadow: 0 0 0 3px rgba(31, 157, 85, 0.15);
        }

        .ta-WO {
          border-color: #e5e7eb;
          background: repeating-linear-gradient(
            135deg,
            #f3f4f6 0 4px,
            #e5e7eb 4px 6px
          );
        }

        .ta-H {
          background: #efeafd;
          border-color: #d9cffb;
          color: #6f42c1;
          font-size: 14px;
        }

        .ta-leave {
          background: #fff1e3;
          border-color: #ffd4a8;
          color: #d9630b;
          letter-spacing: 0.02em;
        }

        .ta-A {
          background: #fdecee;
          border-color: #f7c6cc;
          color: #c62f3d;
        }

        .ta-cell { padding: 5px 2px !important; }
        .ta-legend-item .ta-tile { width: 26px; height: 22px; }
      `}</style>
    </div>
  );
};

export default TeamAttendance;
