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

    const formatMonthParam = (date) => date.toISOString().slice(0, 7);

    const formatMonthLabel = (date) =>
        `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;

    const prevMonth = () => {
        const d = new Date(selectedMonth);
        d.setMonth(d.getMonth() - 1);
        setSelectedMonth(d);
    };

    const nextMonth = () => {
        const d = new Date(selectedMonth);
        d.setMonth(d.getMonth() + 1);
        setSelectedMonth(d);
    };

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
            return <span className="att-tag att-tag-L">Leave{row.leaveWoHol ? ` (${row.leaveWoHol})` : ""}</span>;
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
            {niceText(row.description || "")}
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
        col("in", "In", "8%", { body: timeCell("in") }),
        col("out", "Out", "8%", { body: timeCell("out") }),
        col("late", "Late", "8%", { body: timeCell("late", "late") }),
        col("early", "Early", "8%", { body: timeCell("early", "late") }),
        col("leaveWoHol", "Leave / Weekly Off / Holiday", "11%", { body: leaveWoHolBody }),
        col("tour", "Tour", "6%", { body: tourBody, sortable: false }),
        col("workHr", "Work Hr", "7%", { body: timeCell("workHr", "strong") }),
        col("onDesk", "On Desk", "7%", { body: timeCell("onDesk") }),
        col("offDesk", "Off Desk", "7%", { body: timeCell("offDesk") }),
        col("terrace", "Terrace Hr", "7%", { body: timeCell("terrace") }),
        col("extra", "Extra", "7%", { body: timeCell("extra", "extra") }),
        col("status", "Description", "9%", { body: statusBody }),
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

            {/* META */}
            <div className="card mb-2 eportal-wide-card">
                <div className="card-body py-2 px-3 d-flex justify-content-between align-items-center flex-wrap gap-2 attendance-meta">
                    <div>
                        <strong>Shift:</strong>{" "}
                        {meta?.shift?.START_TIME} - {meta?.shift?.END_TIME}
                    </div>
                    <div><strong>From:</strong> {meta?.startDate}</div>
                    <div><strong>To:</strong> {meta?.endDate}</div>
                    <div><strong>Grace:</strong> {meta?.shift?.GRACE_HRS}</div>
                    <div className="d-flex align-items-center gap-2 attendance-month-nav">
                        <button className="btn btn-light" onClick={prevMonth} title="Previous month">
                            <i className="fas fa-chevron-left" />
                        </button>

                        <span className="attendance-month-label">
                            {formatMonthLabel(selectedMonth)}
                        </span>

                        <button className="btn btn-light" onClick={nextMonth} title="Next month">
                            <i className="fas fa-chevron-right" />
                        </button>
                    </div>
                </div>

            </div>

            {/* TOP BAR */}
            <div className="card mb-2 position-relative eportal-wide-card">

                <div className="card-body py-2 px-3">
                    <div className="d-flex justify-content-between align-items-center flex-wrap">

                        {/* LEFT */}
                        <div className="d-flex align-items-center gap-4">
                            <div>
                                <div className="attendance-today-label">Today</div>
                                <div className="attendance-today-value">
                                    {formatDate(time)}
                                </div>
                            </div>

                            <div>
                                <div className="attendance-today-label">Time</div>
                                <div className="attendance-today-value">
                                    {formatTime(time)}
                                </div>
                            </div>

                            <div>
                                <div className="attendance-today-label">Break</div>
                                <div className="attendance-today-value">
                                    {meta?.todayBreak || "00:00"}
                                </div>
                            </div>
                        </div>

                        {/* RIGHT */}
                        <div className="d-flex align-items-center gap-3 flex-wrap">
                            <MiniStat label="Total Days" value={summary.totalDays} color="bg-primary-transparent" />
                            <MiniStat label="Present Days" value={summary.present} color="bg-success-transparent" />
                            <MiniStat label="Absent Days" value={summary.absent} color="bg-danger-transparent" />
                            <MiniStat label="Leave Days" value={summary.leave} color="bg-warning-transparent" />
                            <MiniStat label="Late Days" value={summary.lateDays} color="bg-info-transparent" />
                            <MiniStat label="Weekly Off Days" value={summary.weekoff} color="bg-secondary-transparent" />
                            <MiniStat label="Holiday Days" value={summary.holidays} color="bg-purple-transparent" />
                        </div>
                    </div>
                </div>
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

/* ================= MINI STAT ================= */

const MiniStat = ({ label, value, color }) => {
    const isLightBg = color?.includes("transparent");

    return (
        <div className="attendance-stat">
            <div
                className={`avatar attendance-stat-value ${color}`}
                style={{ color: isLightBg ? "#212b36" : "#fff" }}
            >
                {value ?? 0}
            </div>

            <div className="attendance-stat-label">
                {label}
            </div>
        </div>
    );
};

export default DailyAttendanceInfo;
