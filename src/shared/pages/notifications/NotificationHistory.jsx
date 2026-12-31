import { useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import { useLocation } from "react-router-dom";
import BreadcrumbNav from "../../components/BreadcrumbNav";
import SDLCalendar from "../../components/calendar/SDLCalendar";
import SDLDataTable from "../../components/datatable/SDLDataTable";
import SDLSearch from "../../components/datatable/SDLSearch";
import SDLReactSelect from "../../components/form/SDLReactSelect";
import ResetButton from "../../components/buttons/ResetButton";
import CancelButton from "../../components/buttons/CancelButton";
import Badge from "../../components/Badge";
import ModalPortal from "../../components/ModalPortal";
import SDLPageLoader from "../../components/SDLPageLoader";
import { getPortalFromPath } from "../../config/portalConfig";
import { handleError, apiError } from "../../services/errorHandler";
import { fetchNotificationHistory } from "../../services/notificationService";
import { markNotificationRead } from "../../store/notificationSlice";
import { toDMYDate, toISODate, isoToDate } from "../../utils/formatUtils";
import { NotificationMessage, renderDescription } from "../../layout/notificationMessage";
import "../../../portals/eportal/assets/css/wideContentPages.css";

/*
 * Notification History (bell panel > "View older notifications"): the user's own notifications
 * between two dates, read and unread. The panel's Archived tab keeps only this month's.
 * Shared by ePortal and HRMS: the portal in the address picks the notifications.
 */

const MAX_DAYS = 366; // the API allows one year at a time

// Notification type (ATTN_TYPE) -> module, by its prefix.
const TYPE_MODULES = [
  ["HELPDESK", "Helpdesk"],
  ["LV_", "Leave"],
  ["OD_", "Outdoor Duty"],
  ["TB_", "Ticket Booking"],
  ["BK_", "Conference Room"],
  ["FM_", "Family Details"],
  ["BW_", "Birthday Wishes"],
];
const moduleOf = (type) => {
  const t = String(type || "").toUpperCase();
  return (TYPE_MODULES.find(([prefix]) => t.startsWith(prefix)) || [null, "General"])[1];
};

const STATUS_OPTIONS = [
  { value: "", label: "All notifications" },
  { value: "U", label: "Unread" },
  { value: "R", label: "Read" },
];
const ALL_MODULES = { value: "", label: "All modules" };

const todayISO = () => toISODate(new Date());
// Default: the last three months (this month and the two before it).
const defaultFrom = () => {
  const d = new Date();
  return toISODate(new Date(d.getFullYear(), d.getMonth() - 2, 1));
};
const addDaysISO = (iso, days) => {
  const d = isoToDate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
};

// "YYYY-MM-DD HH:MI" -> "31-Dec-2026 09:15"
const showDateTime = (value) => {
  if (!value) return "";
  const [day, time] = String(value).split(" ");
  return `${toDMYDate(isoToDate(day))}${time ? ` ${time}` : ""}`;
};

// Plain text of a notification, for the search box.
const plainText = (html) => {
  if (typeof html !== "string") return "";
  return new DOMParser().parseFromString(html, "text/html").body.textContent || "";
};

const NotificationHistory = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const portal = getPortalFromPath(location.pathname);
  const portalHome = `/${portal.key}/dashboard`;

  const [filters, setFilters] = useState(() => ({ from: defaultFrom(), to: todayISO() }));
  const [status, setStatus] = useState("");
  const [module, setModule] = useState("");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [limited, setLimited] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState("");

  /* ---------------- load ---------------- */
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const res = await fetchNotificationHistory({ portal: portal.key, from: filters.from, to: filters.to });
        if (!res?.status) throw apiError(res, "Unable to load the notifications.");
        if (!active) return;
        setRows(
          (res.data?.rows || []).map((r) => ({
            ...r,
            module: moduleOf(r.ATTN_TYPE),
            isRead: Boolean(r.VIEWED_ON),
            text: plainText(r.DESCR),
          })),
        );
        setLimited(Boolean(res.data?.limited));
      } catch (error) {
        if (!active) return;
        setRows([]);
        handleError(error, { context: "Notification History", fallback: "Unable to load the notifications." });
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filters, portal.key]);

  /* ---------------- filters ---------------- */
  // The two dates stay in order and at most a year apart (the other date moves along).
  const setFromDate = (date) => {
    const from = toISODate(date) || defaultFrom();
    setFilters((c) => {
      let to = c.to < from ? from : c.to;
      if (to > addDaysISO(from, MAX_DAYS - 1)) to = addDaysISO(from, MAX_DAYS - 1);
      if (to > todayISO()) to = todayISO();
      return { from, to };
    });
  };
  const setToDate = (date) => {
    const to = toISODate(date) || todayISO();
    setFilters((c) => {
      let from = c.from > to ? to : c.from;
      if (from < addDaysISO(to, -(MAX_DAYS - 1))) from = addDaysISO(to, -(MAX_DAYS - 1));
      return { from, to };
    });
  };

  const resetFilters = () => {
    setFilters({ from: defaultFrom(), to: todayISO() });
    setStatus("");
    setModule("");
    setSearch("");
  };
  const filtersChanged =
    filters.from !== defaultFrom() || filters.to !== todayISO() || status !== "" || module !== "" || search !== "";

  const moduleOptions = useMemo(
    () => [ALL_MODULES, ...[...new Set(rows.map((r) => r.module))].sort().map((m) => ({ value: m, label: m }))],
    [rows],
  );

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === "" || (status === "R") === r.isRead) &&
        (module === "" || r.module === module) &&
        (!q || `${r.text} ${r.module}`.toLowerCase().includes(q)),
    );
  }, [rows, status, module, search]);

  const unreadCount = rows.filter((r) => !r.isRead).length;

  /* ---------------- mark as read (from the popup) ---------------- */
  const markRead = async () => {
    if (!selected || selected.isRead) return;
    setMarkError("");
    setMarking(true);
    const result = await dispatch(markNotificationRead({ id: selected.ID, portal: portal.key }));
    setMarking(false);
    if (markNotificationRead.fulfilled.match(result)) {
      const now = new Date();
      const viewed = `${toISODate(now)} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const update = (r) => (r.ID === selected.ID ? { ...r, isRead: true, VIEWED_ON: viewed } : r);
      setRows((list) => list.map(update));
      setSelected((s) => update(s));
    } else if (!result.meta?.condition) {
      setMarkError(result.payload || "Unable to mark the notification as read.");
    }
  };

  /* ---------------- table ---------------- */
  const columns = [
    {
      field: "ASON_DATE",
      header: "Published On",
      sortable: true,
      body: (r) => showDateTime(r.ASON_DATE),
      style: { width: "15%", whiteSpace: "nowrap" },
    },
    { field: "module", header: "Module", sortable: true, style: { width: "13%" } },
    {
      field: "text",
      header: "Notification",
      body: (r) => <div className="nh-text">{renderDescription(r.DESCR)}</div>,
      style: { width: "47%" },
    },
    {
      field: "isRead",
      header: "Status",
      sortable: true,
      body: (r) =>
        r.isRead ? <Badge text="Read" className="bg-secondary-transparent text-secondary" /> : <Badge text="Unread" className="bg-primary-transparent text-primary" />,
      style: { width: "10%" },
    },
    {
      field: "VIEWED_ON",
      header: "Read On",
      sortable: true,
      body: (r) => (r.VIEWED_ON ? showDateTime(r.VIEWED_ON) : "-"),
      style: { width: "15%", whiteSpace: "nowrap" },
    },
  ];

  return (
    <div className="notification-history-page">
      {loading && <SDLPageLoader />}

      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>Notification History</h4>
            <h6>Your notifications of earlier months. The bell keeps this month&apos;s.</h6>
          </div>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "Notification History" }]} />
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          <div className="row g-2 align-items-end mb-3">
            <div className="col-12 col-sm-6 col-md-3 col-xl-2">
              <label className="form-label" htmlFor="nh-from">From Date</label>
              <SDLCalendar name="nh-from" id="nh-from" value={isoToDate(filters.from)} onChange={setFromDate} allowAllDates maxDate={new Date()} />
            </div>
            <div className="col-12 col-sm-6 col-md-3 col-xl-2">
              <label className="form-label" htmlFor="nh-to">To Date</label>
              <SDLCalendar
                name="nh-to"
                id="nh-to"
                value={isoToDate(filters.to)}
                onChange={setToDate}
                allowAllDates
                minDate={isoToDate(filters.from)}
                maxDate={new Date()}
              />
            </div>
            <div className="col-12 col-sm-6 col-md-3 col-xl-2">
              <label className="form-label">Status</label>
              <SDLReactSelect value={status} options={STATUS_OPTIONS} onChange={(v) => setStatus(v || "")} isClearable={false} />
            </div>
            <div className="col-12 col-sm-6 col-md-3 col-xl-2">
              <label className="form-label">Module</label>
              <SDLReactSelect value={module} options={moduleOptions} onChange={(v) => setModule(v || "")} isClearable={false} />
            </div>
            <div className="col-12 col-xl d-flex flex-wrap gap-2 justify-content-xl-end">
              <ResetButton onClick={resetFilters} disabled={!filtersChanged} />
            </div>
          </div>

          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <SDLSearch value={search} onChange={setSearch} placeholder="Search notifications..." className="mb-0" />
            <small className="text-muted">
              {visibleRows.length} notification(s){unreadCount ? ` · ${unreadCount} unread` : ""} · one year at a time · click a row to open it
            </small>
          </div>
          {limited && (
            <div className="alert alert-warning py-2 small">Only the latest 5,000 are shown. Please choose fewer dates.</div>
          )}

          <SDLDataTable
            data={visibleRows}
            columns={columns}
            dataKey="ID"
            className="eportal-fit-table"
            tableStyle={{ width: "100%", minWidth: "900px", tableLayout: "fixed" }}
            emptyMessage={loading ? " " : "No notifications found for the selected dates."}
            removableSort
            onRowClick={(e) => {
              if (e?.data) {
                setMarkError("");
                setSelected(e.data);
              }
            }}
          />
        </div>
      </div>

      {selected && (
        <ModalPortal>
          <div
            className="modal fade show d-block"
            tabIndex="-1"
            role="dialog"
            aria-label="Notification"
            style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
            onClick={(e) => e.target === e.currentTarget && setSelected(null)}
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h4 className="modal-title">{selected.module}</h4>
                  <button type="button" className="btn-close custom-btn-close p-0" onClick={() => setSelected(null)} aria-label="Close">
                    <i className="ti ti-x" />
                  </button>
                </div>
                <div className="modal-body">
                  <div className="sdlhub-notification__modal-message">
                    <NotificationMessage item={selected} />
                  </div>
                  <div className="text-muted small mt-3">
                    Published on {showDateTime(selected.ASON_DATE)}
                    {selected.VIEWED_ON ? ` · read on ${showDateTime(selected.VIEWED_ON)}` : " · unread"}
                  </div>
                  {markError && <div className="text-danger small mt-2" role="alert">{markError}</div>}
                </div>
                <div className="modal-footer gap-2">
                  {!selected.isRead && (
                    <button type="button" className="btn btn-primary" onClick={markRead} disabled={marking}>
                      <i className="ti ti-checks me-1" aria-hidden="true" />
                      {marking ? "Marking as read..." : "Mark as read"}
                    </button>
                  )}
                  <CancelButton onClick={() => setSelected(null)}>Close</CancelButton>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default NotificationHistory;
