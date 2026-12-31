import { useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import AuthContext from "../../../../shared/auth/AuthContext";
import "./newYear.css";

/*
 * "Happy New Year" popup on ePortal, every year. The last digit of the old year rolls over to the new
 * one, with confetti.
 *   - It opens by itself ONCE per employee and year: at the first login from the greeting day to
 *     8 January. Thank you!, the close button, Esc or a click outside marks it seen (kept in this
 *     browser, by employee and year), so it doesn't open by itself again.
 *   - The "Celebrate <year>" button at the bottom of the dashboard opens it any time from 31 December
 *     to 8 January.
 * The greeting day is 1 January unless GREETING_DAYS names another (e.g. after a holiday). The year
 * shown is the new year (on 31 December, the coming one), so nothing needs changing next year.
 */

/** Greeting day by year when it isn't 1 January ("YYYY-MM-DD"). */
const GREETING_DAYS = { 2027: "2027-01-02" };

/** The last day of the auto popup and the button ("MM-DD"); the button starts on 31 December. */
const LAST_DAY = "01-08";

const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const greetingDay = (year) => GREETING_DAYS[year] || `${year}-01-01`;
/** The year greeted: this year, or in December the coming one. */
const newYear = () => {
  const d = new Date();
  return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
};

const CF_COLORS = ["#f97316", "#0d2b4d", "#f5c451", "#22a06b", "#e5484d", "#3b82f6"];
const CONFETTI = Array.from({ length: 26 }, (_, i) => ({
  left: `${((i * 53) % 96) + 2}%`,
  width: i % 3 ? 8 : 6,
  height: i % 2 ? 14 : 8,
  borderRadius: i % 4 ? 2 : 50,
  background: CF_COLORS[i % CF_COLORS.length],
  "--d": `-${((i * 0.37) % 4.5).toFixed(2)}s`,
}));

const Sparkle = () => (
  <svg
    className="nyg-spark"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#f5c451"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18" />
  </svg>
);

const Greeting = ({ year, name, onClose }) => {
  const text = String(year);
  return (
    <div className="nyg-card">
      {CONFETTI.map((c, i) => (
        <i key={i} className="nyg-bit" style={c} />
      ))}
      <button type="button" className="nyg-close" onClick={onClose} aria-label="Close">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <div className="nyg-body">
        <div className="nyg-year" aria-label={text}>
          <span aria-hidden="true">{text.slice(0, -1)}</span>
          <span className="nyg-roll" aria-hidden="true">
            <span className="nyg-digits">
              <span>{String(year - 1).slice(-1)}</span>
              <span>{text.slice(-1)}</span>
            </span>
          </span>
        </div>
        <h2 id="nyg-title" className="nyg-title nyg-rise">
          Happy New Year!
        </h2>
        <div className="nyg-name nyg-rise">Dear {name},</div>
        <p className="nyg-text nyg-rise">
          A fresh year, fresh goals and new reasons to smile. Wishing you a happy, healthy and successful {year}.
        </p>
        <button type="button" className="nyg-thanks nyg-rise" onClick={onClose}>
          Thank you!
        </button>
      </div>
    </div>
  );
};

const NewYearGreeting = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const onDashboard = location.pathname === "/eportal/dashboard";
  const year = newYear();
  const today = isoToday();
  const lastDay = `${year}-${LAST_DAY}`;
  const buttonShown = today >= `${year - 1}-12-31` && today <= lastDay;
  const autoOpen = today >= greetingDay(year) && today <= lastDay;
  const emp = user?.empcode || "";
  const seenKey = `sdl-newyear-seen-${year}-${emp}`;
  const [shown, setShown] = useState(false); // opened from the button
  const [closed, setClosed] = useState(""); // the key just marked seen (to redraw)
  // Opens by itself until it is marked seen (only once the employee is known).
  const open = shown || (autoOpen && Boolean(emp) && closed !== seenKey && !localStorage.getItem(seenKey));

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      localStorage.setItem(seenKey, "1");
      setClosed(seenKey);
      setShown(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, seenKey]);

  if (!open && !(onDashboard && buttonShown)) return null;

  const close = () => {
    localStorage.setItem(seenKey, "1");
    setClosed(seenKey);
    setShown(false);
  };

  return (
    <>
      {!open && (
        <button type="button" className="nyg-open" onClick={() => setShown(true)}>
          <Sparkle />
          Celebrate {year}
          <span className="nyg-shine" aria-hidden="true" />
        </button>
      )}
      {open && (
        <div className="nyg-overlay" role="dialog" aria-modal="true" aria-labelledby="nyg-title" onClick={close}>
          <div className="nyg-frame" onClick={(event) => event.stopPropagation()}>
            <Greeting year={year} name={user?.name || "Colleague"} onClose={close} />
          </div>
        </div>
      )}
    </>
  );
};

export default NewYearGreeting;
