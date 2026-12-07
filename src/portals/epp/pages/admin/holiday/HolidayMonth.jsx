import { MONTH_NAMES, daysIn, firstWeekday, isoOf } from "./holidayDates";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/*
 * A month of day checkboxes (Monday first), as the old page. Clicking a weekday heading ticks
 * (or, when all are ticked, unticks) that weekday's days of the month: e.g. all Sundays.
 *   view { year, month (0-11) }, onView(view); selected Set of "YYYY-MM-DD"; onChange(Set)
 */
const HolidayMonth = ({ view, onView, selected, onChange, disabled }) => {
  const { year, month } = view;
  const total = daysIn(year, month);
  const lead = firstWeekday(year, month);
  const cells = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  const move = (step) => {
    const d = new Date(year, month + step, 1);
    onView({ year: d.getFullYear(), month: d.getMonth() });
  };

  const toggle = (isos, on) => {
    const next = new Set(selected);
    isos.forEach((iso) => (on ? next.add(iso) : next.delete(iso)));
    onChange(next);
  };

  const toggleWeekday = (col) => {
    const isos = weeks
      .map((w) => w[col])
      .filter(Boolean)
      .map((day) => isoOf(year, month, day));
    toggle(isos, !isos.every((iso) => selected.has(iso)));
  };

  return (
    <div className="epp-hol-month">
      <div className="epp-hol-month-head">
        <button type="button" className="epp-hol-nav" onClick={() => move(-1)} aria-label="Previous month">
          <i className="ti ti-chevron-left" />
        </button>
        <b>
          {MONTH_NAMES[month]} {year}
        </b>
        <button type="button" className="epp-hol-nav" onClick={() => move(1)} aria-label="Next month">
          <i className="ti ti-chevron-right" />
        </button>
      </div>
      <table className="epp-hol-grid">
        <thead>
          <tr>
            {WEEKDAYS.map((name, col) => (
              <th key={name} className={col === 6 ? "is-sun" : ""}>
                <button
                  type="button"
                  onClick={() => toggleWeekday(col)}
                  disabled={disabled}
                  title={`Tick all ${name} of ${MONTH_NAMES[month]}`}
                >
                  {name}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((day, col) => {
                if (!day) return <td key={col} className="is-empty" />;
                const iso = isoOf(year, month, day);
                const on = selected.has(iso);
                return (
                  <td key={col} className={on ? "is-on" : ""}>
                    <label className="epp-hol-day">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={on}
                        onChange={(event) => toggle([iso], event.target.checked)}
                        disabled={disabled}
                      />
                      {day}
                    </label>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default HolidayMonth;
