import { useContext, useState } from "react";
import { STOREIMAGES } from "../../../../../shared/assets/assets";
import AuthContext from "../../../../../shared/auth/AuthContext";
import BirthdayWishModal from "../../../modal/BirthdayWishModal";

// Same default picture as the header (person icon), not the grey "300 x 300" placeholder.
const DEFAULT_AVATAR = STOREIMAGES.PROFILE.AVATAR_1;

const Avatar = ({ emp, size }) => (
  <img
    className="bday-avatar"
    style={{ width: size, height: size, flexBasis: size }}
    src={emp.profile_image || DEFAULT_AVATAR}
    alt=""
    onError={(e) => {
      if (e.currentTarget.src !== DEFAULT_AVATAR) {
        e.currentTarget.src = DEFAULT_AVATAR;
      }
    }}
  />
);

/* One wish per colleague per birthday; on the day or in advance. */
const WishButton = ({ wish, isMe, openWish, compact }) =>
  isMe ? (
    <span className="bday-you">That's you! 🎉</span>
  ) : (
    <button
      type="button"
      className={`btn btn-sm bday-wish-btn ${wish ? "wished" : ""} ${compact ? "compact" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        openWish();
      }}
      title={wish ? "View your wish" : "Send a birthday wish"}
    >
      <i className={`ti ${wish ? "ti-check" : "ti-cake"}`} />
      {!compact && <span className="ms-1">{wish ? "Wished" : "Send Wish"}</span>}
    </button>
  );

const UpcomingBirthdays = ({ data }) => {
  const todayDate = new Date();
  const todayDay = todayDate.getDate();
  const todayMonth = todayDate.toLocaleString("en-GB", { month: "short" });
  const { user } = useContext(AuthContext) || {};

  // Wishes sent in this session (emp_code -> message), so the card updates without a reload.
  const [sentWishes, setSentWishes] = useState({});
  const [wishFor, setWishFor] = useState(null);

  if (!data || Object.keys(data).length === 0) return null;

  const days = Object.entries(data).map(([date, employees]) => {
    const [d, m] = date.split("-");
    const isToday = parseInt(d, 10) === todayDay && m === todayMonth;
    return { date, day: parseInt(d, 10), month: m, isToday, employees: employees || [] };
  });

  const today = days.find((x) => x.isToday);
  // Nearest first by the real date: across the year end 29-Dec comes before 02-Jan.
  const upcoming = days
    .filter((x) => !x.isToday)
    .sort((a, b) => (dateOf(a.date, todayDate) || 0) - (dateOf(b.date, todayDate) || 0));
  const total = days.reduce((n, x) => n + x.employees.length, 0);

  /* Everything one person needs: wish state, click handler, avatar. */
  const personProps = (emp, day) => {
    const wish = sentWishes[emp.emp_code] ?? emp.message;
    const isMe = String(emp.emp_code) === String(user?.empcode ?? "");

    // Wishes can be sent on the birthday or in advance: the card lists
    // birthdays up to 7 days ahead, the same window the backend allows.
    const openWish = () => {
      if (isMe) return;
      setWishFor({
        ...emp,
        message: wish,
        birthdayLabel: day.isToday ? null : formatDate(day.date),
      });
    };

    return { wish, isMe, openWish };
  };

  return (
    <div className="card border-0 shadow-sm birthday-widget flex-grow-1 mb-0">
      {/* Header */}
      <div className="card-header border-0 d-flex align-items-center gap-2">
        <span className="emoji" aria-hidden="true">🎉</span>
        <div className="flex-grow-1 min-w-0">
          <h6 className="fw-semibold mb-0">Upcoming Birthdays</h6>
          <small className="text-muted">
            {total} {total === 1 ? "birthday" : "birthdays"} this week
          </small>
        </div>
        <span className="bday-range">Next 7 days</span>
      </div>

      <div className="card-body pt-1">
        {/* TODAY */}
        {today && (
          <section className="bday-today" aria-label="Birthdays today">
            <div className="bday-today-title">
              <i className="ti ti-confetti me-1" />
              Today &middot; {formatDate(today.date)}
            </div>

            {today.employees.map((emp) => {
              const p = personProps(emp, today);
              return (
                <div key={emp.emp_code} className="bday-today-person">
                  <div className="bday-ring">
                    <Avatar emp={emp} size={54} />
                    <span className="bday-ring-badge" aria-hidden="true">🎂</span>
                  </div>
                  <div className="flex-grow-1 min-w-0">
                    <div className="bday-name" title={emp.name}>{emp.name}</div>
                    <div className="bday-sub">Celebrating today</div>
                  </div>
                  <WishButton {...p} />
                </div>
              );
            })}
          </section>
        )}

        {/* COMING UP */}
        {upcoming.length > 0 && (
          <section aria-label="Coming up">
            <div className="bday-section-title">Coming up</div>

            <ol className="bday-timeline list-unstyled mb-0">
              {upcoming.map((day) => (
                <li key={day.date} className="bday-tl-day">
                  <div className="bday-cal" aria-label={formatDate(day.date)}>
                    <span className="bday-cal-month">{day.month}</span>
                    <span className="bday-cal-date">{day.day}</span>
                    <span className="bday-cal-week">{weekdayOf(day.date, todayDate)}</span>
                  </div>

                  <div className="bday-tl-people">
                    {day.employees.map((emp) => {
                      const p = personProps(emp, day);
                      return (
                        <div
                          key={emp.emp_code}
                          className={`bday-row ${p.isMe ? "" : "clickable"}`}
                          role={p.isMe ? undefined : "button"}
                          tabIndex={p.isMe ? undefined : 0}
                          onClick={p.openWish}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              p.openWish();
                            }
                          }}
                        >
                          <Avatar emp={emp} size={42} />
                          <div className="flex-grow-1 min-w-0">
                            <div className="bday-name" title={emp.name}>{emp.name}</div>
                            <div className="bday-sub">{inDays(day.date, todayDate)}</div>
                          </div>
                          <WishButton {...p} compact />
                        </div>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      {wishFor && (
        <BirthdayWishModal
          employee={wishFor}
          onClose={() => setWishFor(null)}
          onSent={(code, text) =>
            setSentWishes((prev) => ({ ...prev, [code]: text }))
          }
        />
      )}

      {/* Styles */}
      <style>{`
        .birthday-widget {
          background: #fff;
          overflow: hidden;
        }

        /* HEADER */
        .birthday-widget .card-header {
          background: linear-gradient(135deg, #fff7ef 0%, #ffffff 70%);
          padding: 12px 16px;
          border-bottom: 1px solid #f6ebe0 !important;
        }

        .birthday-widget .min-w-0 { min-width: 0; }

        .emoji {
          font-size: 22px;
          animation: pop 1.5s infinite ease-in-out;
        }

        @keyframes pop {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.15); }
        }

        .bday-range {
          font-size: 11px;
          font-weight: 600;
          color: #c76a12;
          background: #fff1e3;
          border: 1px solid #ffd9b3;
          border-radius: 999px;
          padding: 2px 10px;
          white-space: nowrap;
        }

        /* SCROLL (only when a week has a lot of birthdays) */
        .birthday-widget .card-body {
          flex: 1 1 auto;
          min-height: 0;
          overflow-y: auto;
          padding: 12px 14px;
        }

        /* COMMON */
        .bday-avatar {
          border-radius: 50%;
          object-fit: cover;
          background: #fff;
          flex-shrink: 0;
          border: 2px solid #fff;
          box-shadow: 0 0 0 2px #fe9f43;
        }

        .bday-name {
          font-size: 14px;
          font-weight: 600;
          color: #2c2c2c;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .bday-sub {
          font-size: 11.5px;
          color: #8a8f98;
        }

        .bday-you {
          font-size: 11.5px;
          font-weight: 600;
          color: #c76a12;
          white-space: nowrap;
        }

        .bday-wish-btn {
          flex: 0 0 auto;
          display: inline-flex;
          align-items: center;
          font-size: 12px;
          font-weight: 600;
          padding: 4px 12px;
          border-radius: 999px;
          color: #fff;
          background: linear-gradient(135deg, #ffad5a, #fe8a1e);
          border: 0;
          box-shadow: 0 2px 6px rgba(254, 138, 30, 0.35);
          white-space: nowrap;
        }

        .bday-wish-btn:hover {
          color: #fff;
          filter: brightness(1.05);
        }

        .bday-wish-btn.wished {
          color: #1f8a4c;
          background: #e9f8ef;
          border: 1px solid #bfe8cf;
          box-shadow: none;
        }

        .bday-wish-btn.compact {
          width: 32px;
          height: 32px;
          padding: 0;
          justify-content: center;
          font-size: 15px;
        }

        /* TODAY */
        .bday-today {
          position: relative;
          border-radius: 14px;
          padding: 10px 12px 6px;
          margin-bottom: 14px;
          border: 1px solid #ffd98a;
          background:
            radial-gradient(circle at 92% 12%, rgba(255, 152, 0, 0.18) 0 18px, transparent 19px),
            radial-gradient(circle at 80% 85%, rgba(255, 193, 7, 0.20) 0 10px, transparent 11px),
            radial-gradient(circle at 60% 10%, rgba(254, 159, 67, 0.15) 0 6px, transparent 7px),
            linear-gradient(135deg, #fff8e6, #ffe9bf);
        }

        .bday-today-title {
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: #c76a12;
          margin-bottom: 6px;
        }

        .bday-today-person {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 6px 0;
        }

        .bday-today-person + .bday-today-person {
          border-top: 1px solid rgba(199, 106, 18, 0.15);
        }

        .bday-ring {
          position: relative;
          flex: 0 0 auto;
        }

        .bday-ring-badge {
          position: absolute;
          right: -4px;
          bottom: -2px;
          font-size: 15px;
          line-height: 1;
          background: #fff;
          border-radius: 50%;
          padding: 2px;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
        }

        /* COMING UP */
        .bday-section-title {
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: #8a8f98;
          margin: 2px 0 8px;
        }

        .bday-timeline {
          position: relative;
        }

        /* the line joining the date tiles */
        .bday-timeline::before {
          content: "";
          position: absolute;
          left: 25px;
          top: 10px;
          bottom: 10px;
          width: 2px;
          background: linear-gradient(#ffd9b3, #ffe9d6);
        }

        .bday-tl-day {
          position: relative;
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .bday-tl-day + .bday-tl-day {
          margin-top: 10px;
        }

        .bday-cal {
          position: relative;
          z-index: 1;
          flex: 0 0 52px;
          width: 52px;
          border-radius: 10px;
          overflow: hidden;
          text-align: center;
          background: #fff;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
          line-height: 1.1;
        }

        .bday-cal-month {
          display: block;
          background: #fe9f43; /* theme orange */
          color: #fff;
          font-size: 10px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          padding: 2px 0;
        }

        .bday-cal-date {
          display: block;
          font-size: 20px;
          font-weight: 700;
          color: #2c2c2c;
          padding-top: 2px;
        }

        .bday-cal-week {
          display: block;
          font-size: 9.5px;
          color: #8a8f98;
          padding-bottom: 3px;
        }

        .bday-tl-people {
          flex: 1 1 auto;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .bday-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 8px;
          border-radius: 12px;
          background: #fff;
          border: 1px solid #f3e7da;
          transition: background 0.2s ease, box-shadow 0.2s ease;
        }

        .bday-row.clickable {
          cursor: pointer;
        }

        .bday-row.clickable:hover,
        .bday-row.clickable:focus-visible {
          background: #fff8f1;
          box-shadow: 0 3px 10px rgba(254, 159, 67, 0.18);
          outline: none;
        }
      `}</style>
    </div>
  );
};

/* Date of a "27-Nov" key; the list only looks 7 days ahead,
   so a January date seen in December belongs to next year. */
const dateOf = (dateStr, today) => {
  const [day, month] = dateStr.split("-");
  const dt = new Date(`${day} ${month} ${today.getFullYear()}`);
  if (Number.isNaN(dt.getTime())) return null;
  if (dt < new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)) {
    dt.setFullYear(today.getFullYear() + 1);
  }
  return dt;
};

/* Short weekday, e.g. "Sun". */
const weekdayOf = (dateStr, today) => {
  const dt = dateOf(dateStr, today);
  return dt ? dt.toLocaleDateString("en-GB", { weekday: "short" }) : "";
};

/* "Tomorrow" / "In 3 days". */
const inDays = (dateStr, today) => {
  const dt = dateOf(dateStr, today);
  if (!dt) return "";
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const n = Math.round((dt - start) / 86400000);
  if (n <= 0) return "Today";
  if (n === 1) return "Tomorrow";
  return `In ${n} days`;
};

/* Date Formatter */
const formatDate = (dateStr) => {
  const [day, month] = dateStr.split("-");
  const d = parseInt(day, 10);

  const suffix =
    d % 10 === 1 && d !== 11
      ? "st"
      : d % 10 === 2 && d !== 12
        ? "nd"
        : d % 10 === 3 && d !== 13
          ? "rd"
          : "th";

  return `${d}${suffix} ${month}`;
};

export default UpcomingBirthdays;
