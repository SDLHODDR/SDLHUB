import { useEffect, useState, useMemo } from "react";
import { getHolidays, getHolidayRules } from "../../services/holidayService";
import "./../../assets/css/holiday-calendar.css";

import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import EportalPageLoader from "../loader/EportalPageLoader";

import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import "../../assets/css/wideContentPages.css";
import { handleError } from "../../../../shared/services/errorHandler";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* Local date as "YYYY-MM-DD", the same format as holiday.date. */
const toDateKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const titleCase = (text = "") =>
  String(text).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const HolidayCalendar = () => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [holidayRules, setHolidayRules] = useState([]);
  const [rulesLoading, setRulesLoading] = useState(true);

  // Get current portal dynamically
  const portal = getPortalFromPath(window.location.pathname);
  const portalHome = `/${portal.key}/dashboard`;

  /* ================= FETCH DATA ================= */

  const fetchHolidayData = async () => {
    setLoading(true);

    try {
      const res = await getHolidays(year);

      if (res.status) {
        setHolidays(res.data || []);
      } else {
        setHolidays([]);
      }
    } catch (err) {
      handleError(err, { context: "Load holidays", fallback: "Unable to load holidays." });
      setHolidays([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHolidayData();
    fetchHolidayRules();
  }, [year]);

  const fetchHolidayRules = async () => {
    setRulesLoading(true);

    try {
      const res = await getHolidayRules(year);

      if (res.status) {
        setHolidayRules(res.data || []);
      } else {
        setHolidayRules([]);
      }
    } catch (err) {
      handleError(err, { context: "Load holiday rules", fallback: "Unable to load holiday rules." });
      setHolidayRules([]);
    } finally {
      setRulesLoading(false);
    }
  };

  /* ================= SEARCH ================= */

  /*
   * Upcoming holidays first, nearest at the top; once a holiday has passed it moves
   * below them. Both groups run in date order. Today's holiday still counts as upcoming.
   * Dates are "YYYY-MM-DD", so plain string comparison is date order.
   */
  const todayKey = toDateKey(new Date());

  const filteredData = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const rows = query
      ? holidays.filter((item) => item.title?.toLowerCase().includes(query))
      : holidays;

    const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
    const upcoming = rows.filter((h) => String(h.date) >= todayKey).sort(byDate);
    const passed = rows.filter((h) => String(h.date) < todayKey).sort(byDate);

    return [...upcoming, ...passed];
  }, [searchQuery, holidays, todayKey]);

  const rowClass = (row) => (String(row.date) < todayKey ? "holiday-passed" : "");

  const serialBody = (rowData, options) =>
    options.rowIndex + 1 + (options.props.first || 0);

  const holidayBody = (row) => (
    <>
      {row.title}
      {row.type === "O" && (
        <span className="text-muted"> (Optional Leave)</span>
      )}
    </>
  );

  const dateBody = (row) => {
    const date = new Date(row.date);

    const day = String(date.getDate()).padStart(2, "0");

    // Fixed names: some locales give "Sept", other pages use dd-Mon-yyyy.
    const month = MONTHS[date.getMonth()];

    const year = date.getFullYear();

    return `${day}-${month}-${year}`;
  };

  const columns = [
    {
      header: "#",
      body: serialBody,
      style: {
        width: "50px",
        textAlign: "left",
      },
    },
    {
      field: "date",
      header: "Date",
      body: dateBody,
      sortable: true,
      style: {
        width: "160px",
        textAlign: "left",
      },
    },
    {
      field: "day",
      header: "Day",
      body: (row) => titleCase(row.day),
      sortable: true,
      style: {
        width: "140px",
        textAlign: "left",
      },
    },
    {
      field: "title",
      header: "Holiday",
      body: holidayBody,
      sortable: true,
      style: {
        minWidth: "200px",
      },
    },
  ];

  return (
    <>
      {(loading || rulesLoading) && <EportalPageLoader />}
      {/* PAGE HEADER */}

      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>Holiday Calendar</h4>
          </div>
        </div>

        <BreadcrumbNav
          items={[
            { text: "Home", link: portalHome },
            { text: "Holiday Calendar" },
          ]}
        />
      </div>

      {/* YEAR NAVIGATION */}

      <div className="card mb-4 eportal-wide-card">
        <div className="card-body text-center">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <button
              className="btn btn-sm dream-btn"
              onClick={() => setYear((prev) => prev - 1)}
            >
              <i className="fas fa-arrow-left"></i> {year - 1}
            </button>

            <h4 className="mb-0 holiday-year-title">{year}</h4>

            <button
              className="btn btn-sm dream-btn"
              onClick={() => setYear((prev) => prev + 1)}
            >
              {year + 1} <i className="fas fa-arrow-right"></i>
            </button>
          </div>

          <div className="row">
            {Array.from({ length: 12 }, (_, monthIndex) => (
              <div
                key={monthIndex}
                className="col-xl-2 col-lg-3 col-md-4 col-sm-6 mb-4"
              >
                <MonthCalendar
                  year={year}
                  month={monthIndex}
                  holidays={holidays}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* TABLE + NOTES */}

      <div className="row eportal-wide-row">
        {/* TABLE */}

        <div className="col-xl-8">
          <div className="card">
            <div className="card-body">
              <div className="row mb-3">
                <div className="col-12 col-md-auto">
                  <SDLSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search Holiday..."
                  />
                </div>
              </div>
              {loading ? null : filteredData.length === 0 ? (
                <div className="p-4 text-center text-muted">
                  No holidays found
                </div>
              ) : (
                <div className="holiday-calendar-table">
                  <SDLDataTable
                    data={filteredData}
                    columns={columns}
                    loading={false}
                    rows={25}
                    rowClassName={rowClass}
                    emptyMessage="No holidays found"
                    className="holiday-calendar-grid"
                    removableSort
                    tableStyle={{ minWidth: "650px" }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* NOTES */}

        <div className="col-xl-4">
          <div className="card">
            <div className="card-body">
              <h6 className="holiday-note-title">
                <i className="fas fa-info-circle me-2"></i>
                Note
              </h6>

              {rulesLoading ? null : holidayRules.length === 0 ? (
                <div className="text-muted">No rules available</div>
              ) : (
                holidayRules.map((rule, index) => {
                  const cleanHtml = rule.descr.replace(/<\/?html>/gi, "");

                  return (
                    <div
                      key={index}
                      className="holiday-rules-content"
                      dangerouslySetInnerHTML={{
                        __html: cleanHtml,
                      }}
                    />
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

/* ================= MONTH COMPONENT ================= */

const MonthCalendar = ({ year, month, holidays }) => {
  const firstDay = new Date(year, month, 1);
  const lastDate = new Date(year, month + 1, 0).getDate();

  const startDay = firstDay.getDay();
  const today = new Date();

  const holidayMap = useMemo(() => {
    const map = {};

    holidays.forEach((h) => {
      map[h.date] = h.title;
    });

    return map;
  }, [holidays]);

  const monthName = new Date(year, month).toLocaleString("default", {
    month: "long",
  });

  const days = [];

  for (let i = 0; i < startDay; i++) {
    days.push(<div key={`empty-${i}`} className="calendar-day empty" />);
  }

  for (let day = 1; day <= lastDate; day++) {
    const formattedDate = `${year}-${String(month + 1).padStart(
      2,
      "0",
    )}-${String(day).padStart(2, "0")}`;

    const holidayName = holidayMap[formattedDate];

    const currentDate = new Date(year, month, day);

    const isHoliday = !!holidayName;

    const isWeekend = currentDate.getDay() === 0 || currentDate.getDay() === 6;

    const isToday =
      today.getFullYear() === year &&
      today.getMonth() === month &&
      today.getDate() === day;

    days.push(
      <div
        key={day}
        className={`calendar-day
          ${isHoliday ? "holiday-day" : ""}
          ${isWeekend ? "weekoff-day" : ""}
          ${isToday ? "today-day" : ""}`}
        title={holidayName || ""}
      >
        {day}
      </div>,
    );
  }

  return (
    <div className="calendar-card">
      <div className="calendar-header">{monthName}</div>

      <div className="calendar-weekdays">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, index) => (
          <div key={`${d}-${index}`}>{d}</div>
        ))}
      </div>

      <div className="calendar-grid">{days}</div>
    </div>
  );
};

export default HolidayCalendar;
