import { useState, useMemo, useEffect, useId, useRef } from "react";
import { Calendar } from "primereact/calendar";
import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { getCalendarData } from "../../services/calendarService";
import "./SDLCalendar.css";

const SDLCalendar = ({
  /* Field id / name for the date input (an id is generated when neither is given) */
  id,
  name,

  /* =========================================================
     EXISTING STANDALONE CALLBACK
  ========================================================= */
  openModal,

  /* =========================================================
     CONTROLLED USAGE
  ========================================================= */
  value,
  onChange,

  /* =========================================================
     CALENDAR MODE
  ========================================================= */
  mode = "picker",

  /* =========================================================
     BACKWARD COMPATIBILITY
  ========================================================= */
  inline = false,

  /* =========================================================
     CALENDAR OPTIONS
  ========================================================= */
  disabled = false,
  minDate,
  maxDate,
  allowAllDates = false,
  // false: skip the holiday calendar (an employee API), e.g. on the public careers portal.
  showHolidays = true,
  dateFormat = "dd-M-yy",
  locale,
  appendTo = () => document.body,
  baseZIndex = 3000,
  wrapperClassName = "",
  inputClassName = "",
  className = "datepickers customdatePics",
  /* Optional per-day markers: { "YYYY-MM-DD": { className, tooltip } }. The class goes on
     the day's inner span (style it with td > span:has(.class)); the tooltip shows on hover. */
  dayMarks,
  /* Inline calendars: called with the first day of the month shown when the user moves
     to another month (e.g. to load that month's dayMarks). */
  onMonthChange,
  /* Extra legend entries under an inline calendar: [{ label, className }]. */
  legendItems = [],
}) => {
  /* =========================================================
     INTERNAL STATE
  ========================================================= */
  const generatedId = useId();
  const calendarRef = useRef(null);
  const [internalDate, setInternalDate] = useState(null);
  const [holidays, setHolidays] = useState([]);

  /* =========================================================
     DETERMINE DISPLAY MODE
  ========================================================= */
  const isInline = mode === "inline" || inline === true;

  /* =========================================================
     CONTROLLED / UNCONTROLLED
  ========================================================= */
  // A picker driven by its parent (value/onChange) must show exactly the parent's
  // value, including an empty one after a form reset. Only the inline calendars,
  // which pass neither, keep their own selected date.
  const isControlled = value !== undefined || typeof onChange === "function";
  const selectedDate = isControlled ? value ?? null : internalDate;

  /* =========================================================
     TYPING A DATE
  ========================================================= */
  // PrimeReact parses the field on every key and rewrites the text whenever its value
  // changes, even while the field has the cursor (calendar.esm.js, effect on props.value).
  // A half-typed date clears the value, so the text was wiped mid-typing and the field and
  // the form ended up with different dates. While the user types, PrimeReact keeps the value
  // it had when typing began; the parent still gets every change, and on leaving the field
  // the text is redrawn from the parent's value, so what shows is what will be saved.
  // A change the parent makes itself meanwhile (e.g. a form reset) is shown at once. Dates are
  // compared by time, as many parents build a new Date from a string on every render.
  // typedFrom: { value: PrimeReact's value while typing, sent: time of the last value sent }.
  const [typedFrom, setTypedFrom] = useState(undefined);
  // A field disabled while it has the cursor (e.g. the page loads the date just typed) loses
  // it without a blur event: typing is done then too.
  if (disabled && typedFrom) setTypedFrom(undefined);
  const timeOf = (date) => (date instanceof Date ? date.getTime() : null);
  const parentMoved = Boolean(typedFrom) && timeOf(selectedDate) !== typedFrom.sent;
  const newValue = typedFrom && !parentMoved && !disabled ? typedFrom.value : selectedDate;
  // The same Date object while the day is the same: PrimeReact moves an inline calendar back to
  // the value's month whenever it gets a new object (e.g. value={isoToDate(...)} on each render),
  // which undid the user's Previous / Next.
  const valueTime = timeOf(newValue);
  const otherValue = valueTime === null ? newValue : null; // not a Date: passed on as it is
  const calendarValue = useMemo(
    () => (valueTime === null ? otherValue : new Date(valueTime)),
    [valueTime, otherValue],
  );
  // PrimeReact calls onInput twice per key (before and after parsing): act on the first only.
  const typingEvent = useRef(null);
  const handleTyping = (event) => {
    const key = event?.nativeEvent || event;
    if (key && typingEvent.current === key) return;
    typingEvent.current = key;
    if (!typedFrom || parentMoved) setTypedFrom({ value: selectedDate, sent: timeOf(selectedDate) });
  };
  const noteSent = (date) => setTypedFrom((t) => (t ? { ...t, sent: timeOf(date) } : t));
  const handleTypingDone = () => {
    if (typedFrom) setTypedFrom(undefined);
  };

  /* =========================================================
     MONTH SHOWN WHEN THE PICKER OPENS
  ========================================================= */
  // PrimeReact keeps the last month it showed, even after the value is cleared, so a
  // form opened after editing an old record would start on that old month. Each time
  // the popup opens it starts on the selected date, else today, kept within min/max.
  const openingMonth = () => {
    const picked = selectedDate instanceof Date && !Number.isNaN(selectedDate.getTime());
    let date = picked ? new Date(selectedDate) : new Date();
    if (minDate instanceof Date && date < minDate) date = new Date(minDate);
    if (maxDate instanceof Date && date > maxDate) date = new Date(maxDate);
    return date;
  };
  const [viewDate, setViewDate] = useState(openingMonth);
  // Inline calendars keep PrimeReact's own month. A parent that wants month changes gets them
  // from PrimeReact's onMonthChange: controlling viewDate instead loses the year when the month
  // crosses it (January 2027 -> "December 2027" shown, then January 2028 on Next).
  const tracksMonth = isInline && typeof onMonthChange === "function";

  /* =========================================================
     LOAD CALENDAR DATA
  ========================================================= */
  useEffect(() => {
    if (!showHolidays) return undefined;
    let mounted = true;

    const loadCalendar = async () => {
      try {
        const response = await getCalendarData();

        if (!mounted) return;

        const calendarData = Array.isArray(response?.data)
          ? response.data
          : [];

        const normalized = calendarData
          .filter((item) => item?.date)
          .map((item) => {
            const dateString = String(item.date).substring(0, 10);
            const parts = dateString.split("-");

            let dateObj = new Date(item.date);

            if (parts.length === 3 && parts[0].length === 4) {
              const year = Number(parts[0]);
              const month = Number(parts[1]) - 1;
              const day = Number(parts[2]);

              dateObj = new Date(year, month, day);
            }

            return {
              date: dateObj,
              dateStr: dateString,
              type: item.HOL_TYPE,
              descr: item.title,
              bgColor: item.HOL_TYPE_COLOR,
              textColor: item.HOL_TYPE_TEXT_COLOR,
            };
          });

        setHolidays(normalized);
      } catch (error) {
        console.error("SDLCalendar load error:", error);
        if (mounted) {
          setHolidays([]);
        }
      }
    };

    loadCalendar();

    return () => {
      mounted = false;
    };
  }, [showHolidays]);

  /* =========================================================
     TOOLTIP
  ========================================================= */
  const renderTooltip = (text) => (props) => (
    <Tooltip
      id="tooltip-holiday"
      {...props}
      className="sdl-calendar-tooltip"
    >
      {text}
    </Tooltip>
  );

  /* =========================================================
     HOLIDAY MAP
  ========================================================= */
  const holidayMap = useMemo(() => {
    const map = {};
    holidays.forEach((holiday) => {
      if (holiday?.dateStr) {
        map[holiday.dateStr] = holiday;
      }
    });
    return map;
  }, [holidays]);

  /* =========================================================
     PRIMEREACT DATE -> YYYY-MM-DD
  ========================================================= */
  const getDateKey = (date) => {
    if (!date) return "";
    return `${date.year}-${String(date.month + 1).padStart(2, "0")}-${String(
      date.day
    ).padStart(2, "0")}`;
  };

  /* =========================================================
     JS DATE -> YYYY-MM-DD
  ========================================================= */
  const formatDateKey = (date) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      return "";
    }

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(date.getDate()).padStart(2, "0")}`;
  };

  /* =========================================================
     CALENDAR DATE TEMPLATE
  ========================================================= */
  const dateTemplate = (date) => {
    const key = getDateKey(date);
    const holiday = holidayMap[key];

    const mark = dayMarks?.[key];

    let tooltipText = null;

    if (holiday?.type === "W") {
      tooltipText = `Weekend: ${holiday.descr || ""}`;
    } else if (holiday?.type === "H") {
      tooltipText = `Holiday: ${holiday.descr || ""}`;
    } else if (holiday?.type === "O") {
      tooltipText = `Optional Holiday: ${holiday.descr || ""}`;
    }
    if (mark?.tooltip) {
      tooltipText = tooltipText ? `${mark.tooltip} · ${tooltipText}` : mark.tooltip;
    }

    const today = new Date();
    const isToday =
      date.day === today.getDate() &&
      date.month === today.getMonth() &&
      date.year === today.getFullYear();

    const content = (
      <span
        className={`sdl-calendar-day${holiday?.type === "W" ? " sdl-calendar-day-weekend" : ""}${holiday?.type === "H" ? " sdl-calendar-day-holiday" : ""}${holiday?.type === "O" ? " sdl-calendar-day-optional" : ""}${isToday ? " sdl-calendar-day-today" : ""}${mark?.className ? ` ${mark.className}` : ""}`}
      >
        {date.day}
      </span>
    );

    if (!tooltipText) {
      return content;
    }

    return (
      <OverlayTrigger
        placement="top"
        overlay={renderTooltip(tooltipText)}
        container={document.body}
      >
        <span style={{ display: "inline-block" }}>{content}</span>
      </OverlayTrigger>
    );
  };

  /* =========================================================
     HANDLE DATE SELECTION
  ========================================================= */
  const handleChange = (event) => {
    const selected = event?.value;

    /* CLEAR DATE */
    if (!selected) {
      noteSent(null);
      if (!isControlled) {
        setInternalDate(null);
      }
      if (typeof onChange === "function") {
        onChange(null);
      }
      return;
    }

    /* VALIDATE DATE */
    if (!(selected instanceof Date) || Number.isNaN(selected.getTime())) {
      console.error("SDLCalendar received invalid date:", selected);
      return;
    }

    /* HOLIDAY VALIDATION */
    const key = formatDateKey(selected);
    const holiday = holidayMap[key];

    if (!allowAllDates && holiday && (holiday.type === "H" || holiday.type === "W")) {
      // A typed holiday clears the field; keeping the last value would leave the form holding
      // a date other than the one typed (a click on a holiday just does nothing).
      if (event?.originalEvent?.type === "input") {
        noteSent(null);
        if (!isControlled) setInternalDate(null);
        if (typeof onChange === "function") onChange(null);
      }
      return;
    }

    /* UPDATE STATE */
    noteSent(selected);
    if (!isControlled) {
      setInternalDate(selected);
    }

    if (typeof onChange === "function") {
      onChange(selected);
    }

    // Only fire openModal when in standalone/inline main-dashboard view
    if (isInline && typeof openModal === "function") {
      openModal({
        mode: "create",
        modalDate: selected,
      });
    }
  };

  /* =========================================================
     OPEN ON CLICK ONLY
  ========================================================= */
  // A popup form puts the cursor in its first field (utils/modalAutoFocus.js), and a failed
  // save in the first wrong one. With PrimeReact's showOnFocus that opened the picker over
  // the form, so it is off: the picker opens on a click in the field, the icon or Arrow Down.
  //
  // PrimeReact takes the focus out of the field when the popup opens, so a date typed after
  // clicking in the field (or pressing Arrow Down) went nowhere and the field kept its old
  // date. When the popup was opened from the field the cursor goes back there: typing works
  // and the popup follows. Arrow Down again, with the popup open, moves into the day grid.
  const keepInputFocus = useRef(false);
  const refocusInput = () => {
    const input = calendarRef.current?.getInput();
    if (keepInputFocus.current && input && document.activeElement !== input) input.focus();
  };
  const openedFromField = () => {
    keepInputFocus.current = true;
    setTimeout(refocusInput, 0);
  };
  const handleFieldClick = (event) => {
    const calendar = calendarRef.current;
    if (!isInline && calendar && event.target === calendar.getInput() && !calendar.getOverlay()) {
      calendar.show();
      openedFromField();
    }
  };
  // Capture phase: runs before PrimeReact's own Arrow Down handler opens the popup.
  const handleFieldKeyDown = (event) => {
    const calendar = calendarRef.current;
    if (isInline || event.key !== "ArrowDown" || !calendar || event.target !== calendar.getInput()) return;
    if (calendar.getOverlay()) keepInputFocus.current = false;
    else openedFromField();
  };

  /* =========================================================
     RENDER
  ========================================================= */
  return (
    <div
      className={
        isInline
          ? "sdl-calendar-wrapper sdl-calendar-inline-wrapper"
          : `sdl-calendar-wrapper ${wrapperClassName}`.trim()
      }
      onClick={handleFieldClick}
      onKeyDownCapture={handleFieldKeyDown}
    >
      <Calendar
        ref={calendarRef}
        showOnFocus={false}
        className={isInline ? "sdl-inline-calendar" : className}
        inputClassName={inputClassName}
        inputId={id || generatedId}
        name={name}
        value={calendarValue}
        onChange={handleChange}
        onInput={isInline ? undefined : handleTyping}
        onBlur={isInline ? undefined : handleTypingDone}
        inline={isInline}
        disabled={disabled}
        minDate={minDate}
        maxDate={maxDate}
        viewDate={isInline ? undefined : viewDate}
        onViewDateChange={isInline ? undefined : (event) => setViewDate(event.value)}
        onMonthChange={
          tracksMonth
            ? ({ month, year }) => onMonthChange(new Date(year, month - 1, 1)) // month is 1-12
            : undefined
        }
        onShow={
          isInline
            ? undefined
            : () => {
                setViewDate(openingMonth());
                refocusInput();
              }
        }
        onHide={
          isInline
            ? undefined
            : () => {
                keepInputFocus.current = false;
              }
        }
        dateFormat={dateFormat}
        locale={locale}
        dateTemplate={dateTemplate}
        showIcon={!isInline}
        placeholder={!isInline ? "dd-Mon-yyyy" : undefined}
        /* Mount popup overlay to body so PrimeReact calculates proper positions */
        appendTo={appendTo}
        autoZIndex={true}
        baseZIndex={baseZIndex}
        panelClassName="sdl-calendar-panel"
      />
      {/* Key for the day colours (inline calendars only). */}
      {isInline && (showHolidays || legendItems.length > 0) && (
        <div className="sdl-calendar-legend" aria-hidden="true">
          {legendItems.map((item) => (
            <span key={item.label}><i className={`sdl-legend-dot ${item.className || ""}`} />{item.label}</span>
          ))}
          {showHolidays && (
            <>
              <span><i className="sdl-legend-dot sdl-legend-weekend" />Weekend</span>
              <span><i className="sdl-legend-dot sdl-legend-holiday" />Holiday</span>
              <span><i className="sdl-legend-dot sdl-legend-optional" />Optional Holiday</span>
              <span><i className="sdl-legend-dot sdl-legend-today" />Today</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default SDLCalendar;
