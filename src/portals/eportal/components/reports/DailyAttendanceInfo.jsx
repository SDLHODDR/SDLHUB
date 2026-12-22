import { useEffect, useState } from "react";
import { getAttendance } from "../../services/attendanceService";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import "../../assets/css/wideContentPages.css";
import "../../assets/css/attendanceInfo.css";
import EportalPageLoader from "../loader/EportalPageLoader";

// Fixed names: en-GB gives "Sept"; other pages use dd-Mon-yyyy.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Summary tiles: key = field of meta.summary, tone = colour in attendanceInfo.css.
const STATS = [
    { key: "totalDays", label: "Total Days", icon: "ti-calendar", tone: "total" },
    { key: "present", label: "Present Days", icon: "ti-user-check", tone: "present" },
    { key: "absent", label: "Absent Days", icon: "ti-user-x", tone: "absent" },
    { key: "leave", label: "Leave Days", icon: "ti-plane-departure", tone: "leave" },
    { key: "lateDays", label: "Late Days", icon: "ti-clock-exclamation", tone: "late" },
    { key: "weekoff", label: "Weekly Offs", icon: "ti-home", tone: "weekoff" },
    { key: "holidays", label: "Holidays", icon: "ti-confetti", tone: "holiday" },
];

const DailyAttendanceInfo = () => {

    const [data, setData] = useState([]);
    const [meta, setMeta] = useState({});
    const [summary, setSummary] = useState({});
    const [loading, setLoading] = useState(false); // overlay loading
    const [initialLoading, setInitialLoading] = useState(true); // first load skeleton
    const [error, setError] = useState(null);

    const [time, setTime] = useState(new Date());
    const [selectedMonth, setSelectedMonth] = useState(new Date());

	// Get current portal dynamically
	const portal = getPortalFromPath(location.pathname);
	const portalHome = `/${portal.key}/dashboard`;


    /* ================= LIVE CLOCK ================= */
    useEffect(() => {
        const t = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(t);
    }, []);

    /* ================= MONTH ================= */

    // Local month: toISOString() is UTC, the previous month till 05:30 on the 1st.
    const formatMonthParam = (date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

    const formatMonthLabel = (date) =>
        `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;

    // Always the 1st: from the 31st, "month + 1" would skip a shorter month.
    const moveMonth = (step) =>
        setSelectedMonth((d) => new Date(d.getFullYear(), d.getMonth() + step, 1));

    /* ================= FETCH ================= */

    useEffect(() => {
        const controller = new AbortController();

        const fetchAttendance = async () => {
            try {
                setError(null);

                if (!initialLoading) setLoading(true);

                const res = await getAttendance(
                    formatMonthParam(selectedMonth),
                    controller.signal
                );

                if (res.status) {
                    const apiData = res.data || [];

                    setData(apiData);
                    setMeta(res.meta || {});
                    setSummary(res.meta?.summary || {});

                } else {
                    setError(res.message || "API Error");
                }
            } catch (err) {
                if (err.name !== "CanceledError") {
                    setError(err.message);
                }
            } finally {
                setLoading(false);
                setInitialLoading(false);
            }
        };

        fetchAttendance();
        return () => controller.abort();
    }, [selectedMonth]);


    /* ================= FORMAT ================= */

    const formatTime = (date) =>
        date.toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
        });

    const formatDate = (date) =>
        `${String(date.getDate()).padStart(2, "0")}-${MONTHS[date.getMonth()]}-${date.getFullYear()}`;

    /* ================= STATES ================= */

    if (initialLoading) return <EportalPageLoader />;

    if (error) return <p className="text-danger">{error}</p>;

    /* ================= CELLS ================= */

    const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const todayKey = `${time.getFullYear()}-${time.getMonth()}-${time.getDate()}`;
    const monthKey = `${selectedMonth.getFullYear()}-${selectedMonth.getMonth()}`;

    // In / Out with the arrows of the dashboard's "Last 10 Days" widget.
    const punchCell = (field, icon) => (row) => {
        const v = row[field];
        if (!v || v === "-") return nil;
        return (
            <span className="att-time">
                <i className={`ti ${icon} att-arrow-${field}`} />
                {v}
            </span>
        );
    };

    const nil = <span className="att-nil">–</span>;

    // Blank / "-" / a 00:00 on a day nobody worked shows a soft dash.
    const timeCell = (field, tone) => (row) => {
        const v = row[field];
        if (!v || v === "-" || (/^00:00(:00)?$/.test(v) && row.status !== "P")) return nil;
        return <span className={`att-time ${tone ? `att-${tone}` : ""}`}>{v}</span>;
    };

    const dateBody = (row) => {
        const d = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), row.date);
        return (
            <span className="att-date">
                <b>{String(row.date).padStart(2, "0")}</b>
                <small>{WEEKDAYS[d.getDay()]}</small>
            </span>
        );
    };

    // Full words instead of the old W / H / leave code.
    const leaveWoHolBody = (row) => {
        if (row.status === "W") return <span className="att-tag att-tag-W">Weekly Off</span>;
        if (row.status === "H") return <span className="att-tag att-tag-H">Holiday</span>;
        if (row.status === "L") {
            const label = row.leaveDays === 0.5 ? "Half Day" : "Leave";
            return <span className="att-tag att-tag-L">{label}{row.leaveWoHol ? ` (${row.leaveWoHol})` : ""}</span>;
        }
        return nil;
    };

    const tourBody = (row) => {
        if (row.tour === "T") return <span className="att-tag att-tag-T">Tour</span>;
        if (row.tour === "R") return <span className="att-tag att-tag-U">Requested</span>;
        return nil;
    };

    // "DIWALI PADWA" -> "Diwali Padwa"; mixed-case text is left as it is.
    const niceText = (t = "") =>
        t === t.toUpperCase() ? t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : t;

    const statusBody = (row) => (
        <span className={`att-pill att-pill-${row.status || "U"}`}>
            <span className="att-pill-dot" />
            {/* a leave day holds the leave code (PL, SL): keep its capitals */}
            {row.status === "L"
                ? `${row.description}${row.leaveDays === 0.5 ? " (Half Day)" : ""}`
                : niceText(row.description || "")}
        </span>
    );

    const rowClass = (row) => ({
        "att-row-off": row.status === "W" || row.status === "H",
        "att-row-leave": row.status === "L",
        "att-row-upcoming": row.status === "U",
        "att-row-today": `${monthKey}-${row.date}` === todayKey,
    });

    // Same order as the old ePortal attendance sheet. Times are HH:MM:SS where
    // the old page showed seconds (In, Out, Late, Early, Extra).
    const col = (field, header, width, extra = {}) => ({
        field, header, sortable: true, style: { width }, ...extra,
    });

    const columns = [
        col("date", "Date", "7%", { body: dateBody, headerStyle: { whiteSpace: "nowrap" } }),
        col("in", "In", "8%", { body: punchCell("in", "ti-arrow-down-right") }),
        col("out", "Out", "8%", { body: punchCell("out", "ti-arrow-up-right") }),
        col("late", "Late", "7.5%", { body: timeCell("late", "late") }),
        col("early", "Early", "7.5%", { body: timeCell("early", "late") }),
        col("leaveWoHol", "Leave / Weekly Off / Holiday", "10%", { body: leaveWoHolBody }),
        col("tour", "Tour", "6.5%", { body: tourBody, sortable: false }),
        col("workHr", "Work Hr", "7%", { body: timeCell("workHr", "strong") }),
        col("onDesk", "On Desk", "7%", { body: timeCell("onDesk") }),
        col("offDesk", "Off Desk", "7%", { body: timeCell("offDesk") }),
        col("terrace", "Terrace Hr", "7.5%", { body: timeCell("terrace") }),
        col("extra", "Extra", "7%", { body: timeCell("extra", "extra") }),
        col("status", "Description", "10%", { body: statusBody }),
    ];

    return (
        <>
            {loading && <EportalPageLoader />}
            {/* HEADER */}

            <div className="page-header">
                <div className="add-item d-flex">
                    <div className="page-title">
                        <h4>Daily Attendance Information</h4>
                    </div>
                </div>

                 <BreadcrumbNav
                 items={[
                    { text: "Home", link: portalHome },
                    { text: "Daily Attendance Information" },
                ]}
                />

            </div>

            {/* MONTH, SHIFT AND TODAY */}
            <div className="card mb-3 eportal-wide-card">
                <div className="card-body att-head">
                    <div className="att-month">
                        <button type="button" className="att-month-btn" onClick={() => moveMonth(-1)} title="Previous month" aria-label="Previous month">
                            <i className="ti ti-chevron-left" />
                        </button>
                        <div className="att-month-text">
                            <strong>{formatMonthLabel(selectedMonth)}</strong>
                            <span>{meta?.startDate} to {meta?.endDate}</span>
                        </div>
                        <button type="button" className="att-month-btn" onClick={() => moveMonth(1)} title="Next month" aria-label="Next month">
                            <i className="ti ti-chevron-right" />
                        </button>
                    </div>

                    <div className="att-facts">
                        <Fact icon="ti-briefcase" label="Shift" value={`${meta?.shift?.START_TIME || "-"} - ${meta?.shift?.END_TIME || "-"}`} />
                        <Fact icon="ti-hourglass" label="Grace" value={meta?.shift?.GRACE_HRS || "-"} />
                        <Fact icon="ti-calendar-event" label="Today" value={formatDate(time)} />
                        <Fact icon="ti-clock" label="Time" value={formatTime(time)} />
                    </div>
                </div>
            </div>

            {/* SUMMARY */}
            <div className="att-stats eportal-wide-card mb-3">
                {STATS.map(({ key, ...stat }) => (
                    <MiniStat key={key} value={summary[key]} {...stat} />
                ))}
            </div>

            {/* TABLE */}
            <div className="card position-relative eportal-wide-card">

                <div className="card-body">
                    <div className="attendance-table">
                        <SDLDataTable
                            data={data}
                            columns={columns}
                            loading={false}
                            emptyMessage={loading ? " " : "No attendance records found"}
                            className="adaily-attendance-grid eportal-fit-table"
                            tableStyle={{ width: "100%", minWidth: "100%", tableLayout: "fixed" }}
                            scrollable={false}
                            // 13 columns, a row per day: easier to scan as a grid scrolled sideways
                            // than as 31 cards on a phone.
                            stackOnPhone={false}
                            // The whole month on one page (up to 31 days), no paging.
                            rows={31}
                            paginator={false}
                            rowClassName={rowClass}
                        />
                    </div>
                </div>
            </div>
        </>
    );
};

/* ================= HEADER FACT / SUMMARY TILE ================= */

const Fact = ({ icon, label, value }) => (
    <div className="att-fact">
        <i className={`ti ${icon}`} />
        <div>
            <span>{label}</span>
            <strong>{value}</strong>
        </div>
    </div>
);

const MiniStat = ({ icon, label, value, tone }) => (
    <div className={`att-stat att-stat-${tone}`}>
        <span className="att-stat-icon"><i className={`ti ${icon}`} /></span>
        <div>
            <strong>{value ?? 0}</strong>
            <span>{label}</span>
        </div>
    </div>
);

export default DailyAttendanceInfo;
