import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import ResetButton from "../../../../shared/components/buttons/ResetButton";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import {
  handleError,
  apiError,
} from "../../../../shared/services/errorHandler";
import {
  isoToDate,
  toDMYDate,
  toISODate,
} from "../../../../shared/utils/formatUtils";
import { getHelpdesk } from "../../services/helpdeskService";
import HelpdeskNewTicketModal from "../../modal/HelpdeskNewTicketModal";
import HelpdeskTicketModal from "../../modal/HelpdeskTicketModal";
import { PriorityTag, Stars, StatusBadge } from "./helpdesk/helpdeskParts";
import "../../assets/css/wideContentPages.css";
import "../../assets/css/helpdesk.css";

/*
 * My Activities > Helpdesk.
 *   My Tickets  tickets the employee raised to a department (IT, HR, Admin...)
 *   Queue       for helpdesk managers (every ticket of their department, to assign) and the people
 *               tickets are assigned to (to work on them). Admins see every department.
 * Click a ticket for its conversation and the steps the employee can take.
 */

const OPEN = ["N", "A", "P", "W"];

const MINE_TILES = [
  {
    key: "open",
    label: "Open",
    icon: "ti-ticket",
    color: "#2563eb",
    test: (r) => ["N", "A", "P"].includes(r.status),
  },
  {
    key: "reply",
    label: "Needs your reply",
    icon: "ti-message-question",
    color: "#d97706",
    test: (r) => r.status === "W",
  },
  {
    key: "confirm",
    label: "Resolved, to confirm",
    icon: "ti-circle-check",
    color: "#059669",
    test: (r) => r.status === "R",
  },
  {
    key: "closed",
    label: "Closed / cancelled",
    icon: "ti-archive",
    color: "#6b7280",
    test: (r) => ["C", "X"].includes(r.status),
  },
];

const QUEUE_TILES = [
  {
    key: "new",
    label: "New, not assigned",
    icon: "ti-inbox",
    color: "#0891b2",
    test: (r) => r.status === "N",
  },
  {
    key: "mine",
    label: "Assigned to me",
    icon: "ti-user-check",
    color: "#ff9f43",
    test: (r) => r.isMineToWork && OPEN.includes(r.status),
  },
  {
    key: "work",
    label: "In progress",
    icon: "ti-progress",
    color: "#2563eb",
    test: (r) => ["A", "P", "W"].includes(r.status),
  },
  {
    key: "overdue",
    label: "Overdue",
    icon: "ti-alarm",
    color: "#dc2626",
    test: (r) => r.overdue,
  },
  {
    key: "resolved",
    label: "Resolved, to confirm",
    icon: "ti-circle-check",
    color: "#059669",
    test: (r) => r.status === "R",
  },
  {
    // Raised in the period chosen (3 months / 6 months / 1 year), as the list.
    key: "closed",
    label: "Closed / cancelled",
    icon: "ti-archive",
    color: "#6b7280",
    test: (r) => ["C", "X"].includes(r.status),
  },
];

/* Queue with "Any date": open tickets always, closed / cancelled ones raised in the last ... days. */
const QUEUE_CLOSED_DAYS = 90;
/* Raised date ranges for the dropdown: [from, to] as YYYY-MM-DD, worked out on the day chosen.
   "Any date" clears the dates; "Custom" keeps them for typing / picking. */
const RANGES = [
  { value: "any", label: "Any date" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week", label: "This Week" },
  { value: "last7", label: "Last 7 Days" },
  { value: "month", label: "This Month" },
  { value: "prevMonth", label: "Previous Month" },
  { value: "last3m", label: "Last 3 Months" },
  { value: "last6m", label: "Last 6 Months" },
  { value: "year", label: "This Year" },
  { value: "custom", label: "Custom" },
];
const rangeDates = (key) => {
  const t = new Date();
  const d = (y, m, day) => toISODate(new Date(y, m, day));
  const [y, m, day] = [t.getFullYear(), t.getMonth(), t.getDate()];
  switch (key) {
    case "today":
      return [d(y, m, day), d(y, m, day)];
    case "yesterday":
      return [d(y, m, day - 1), d(y, m, day - 1)];
    case "week": // Monday to today
      return [d(y, m, day - ((t.getDay() + 6) % 7)), d(y, m, day)];
    case "last7":
      return [d(y, m, day - 6), d(y, m, day)];
    case "month":
      return [d(y, m, 1), d(y, m, day)];
    case "prevMonth":
      return [d(y, m - 1, 1), d(y, m, 0)];
    case "last3m": // e.g. 30-Sep to 30-Dec
      return [d(y, m - 3, day), d(y, m, day)];
    case "last6m":
      return [d(y, m - 6, day), d(y, m, day)];
    case "year":
      return [d(y, 0, 1), d(y, m, day)];
    default:
      return null;
  }
};

const daysAgoISO = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - (n - 1));
  return toISODate(d);
};

const Helpdesk = () => {
  const [view, setView] = useState("mine");
  const [data, setData] = useState(null);
  const [hasQueue, setHasQueue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tile, setTile] = useState(null);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  // Raised date filter (YYYY-MM-DD, "" = no limit). In the queue it also replaces the period.
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [range, setRange] = useState("any"); // the dropdown in front of the dates
  const [raising, setRaising] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  /* Queue: the server sends the open tickets and the closed / cancelled ones raised since
     a date, up to today. Closed ones are needed from: the From date; nothing (= all) when
     only a To date is chosen; else the start of the period. The page filters the rest. */
  const periodFrom = daysAgoISO(QUEUE_CLOSED_DAYS);
  const needFrom =
    view === "queue" ? dateFrom || (dateTo ? "" : periodFrom) : null;
  // What is loaded: { view, from ("" = all), key }. A narrower range needs no new load.
  const loadedRef = useRef({ view: null, from: null, key: -1 });
  const loadSeq = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const seq = ++loadSeq.current;
    const run = async () => {
      const l = loadedRef.current;
      if (
        view === "queue" &&
        l.view === "queue" &&
        l.key === reloadKey &&
        (l.from === "" || (needFrom !== "" && l.from <= needFrom))
      ) {
        setLoading(false); // a load cancelled just before may have left it on
        return;
      }
      setLoading(true);
      try {
        const filters =
          view === "queue"
            ? {
                view,
                from: needFrom,
                to: toISODate(new Date()),
                noFrom: needFrom === "",
              }
            : { view };
        const res = await getHelpdesk(filters, { signal: controller.signal });
        if (!res?.status) throw apiError(res, "Unable to load the helpdesk.");
        loadedRef.current = { view, from: needFrom, key: reloadKey };
        setData(res.data);
        setHasQueue(Boolean(res.data?.roles?.hasQueue));
      } catch (error) {
        if (controller.signal.aborted) return;
        loadedRef.current = { view: null, from: null, key: -1 };
        setData((current) => (current ? { ...current, rows: [] } : current));
        handleError(error, {
          context: "Load helpdesk",
          fallback: "Unable to load the helpdesk.",
        });
      } finally {
        // Only the latest load turns the spinner off.
        if (seq === loadSeq.current) setLoading(false);
      }
    };
    run();
    return () => controller.abort();
  }, [view, needFrom, reloadKey]);

  /* Tickets raised between the dates chosen (both ends included). With no dates, the queue
     keeps open tickets and closed / cancelled ones of the period. The tiles count these too. */
  const usingDates = Boolean(dateFrom || dateTo);
  const rows = useMemo(
    () =>
      (data?.rows || []).filter((r) => {
        if (usingDates)
          return (
            (!dateFrom || r.raisedIso >= dateFrom) &&
            (!dateTo || r.raisedIso <= dateTo)
          );
        if (view === "queue" && ["C", "X"].includes(r.status))
          return r.raisedIso >= periodFrom;
        return true;
      }),
    [data, usingDates, dateFrom, dateTo, view, periodFrom],
  );
  const datesText = !usingDates
    ? ""
    : dateFrom && dateTo
      ? dateFrom === dateTo
        ? `Showing tickets raised on ${toDMYDate(isoToDate(dateFrom))}.`
        : `Showing tickets raised from ${toDMYDate(isoToDate(dateFrom))} to ${toDMYDate(isoToDate(dateTo))}.`
      : dateFrom
        ? `Showing tickets raised from ${toDMYDate(isoToDate(dateFrom))} to today.`
        : `Showing tickets raised up to ${toDMYDate(isoToDate(dateTo))}.`;
  const tiles = view === "queue" ? QUEUE_TILES : MINE_TILES;

  const counts = useMemo(() => {
    const c = {};
    tiles.forEach((t) => (c[t.key] = rows.filter(t.test).length));
    return c;
  }, [rows, tiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const tileTest = tiles.find((t) => t.key === tile)?.test;
    return rows.filter((r) => {
      if (tileTest && !tileTest(r)) return false;
      if (status && r.status !== status) return false;
      if (!q) return true;
      return [
        r.no,
        r.title,
        r.desk,
        r.category,
        r.priorityText,
        r.statusText,
        r.raisedBy,
        r.raisedDept,
        r.raisedDesig,
        r.assignedTo,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [rows, tiles, tile, status, search]);

  const changeView = (next) => {
    if (next === view) return;
    setView(next);
    setTile(null);
    setStatus("");
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setRange("any");
  };

  const clearDates = () => {
    setDateFrom("");
    setDateTo("");
    setRange("any");
  };
  const changeRange = (key) => {
    if (key === "custom") {
      setRange("custom"); // keeps the dates: pick or type them
      return;
    }
    const dates = rangeDates(key);
    if (!dates) return clearDates();
    setRange(key);
    setDateFrom(dates[0]);
    setDateTo(dates[1]);
  };
  // A date picked or typed by hand makes the range Custom (Any date when both are cleared).
  const changeFrom = (date) => {
    const from = toISODate(date) || "";
    setDateFrom(from);
    if (from && dateTo && dateTo < from) setDateTo(from);
    setRange(from || dateTo ? "custom" : "any");
  };
  const changeTo = (date) => {
    const to = toISODate(date) || "";
    setDateTo(to);
    if (to && dateFrom && dateFrom > to) setDateFrom(to);
    setRange(to || dateFrom ? "custom" : "any");
  };

  const reset = () => {
    setTile(null);
    setStatus("");
    setSearch("");
    clearDates();
    reload(); // Reset also fetches the latest tickets
  };

  const columns = [
    {
      header: "Ticket",
      field: "id",
      sortable: true,
      sortFunction: (e) =>
        [...e.data].sort((a, b) => (Number(a.id) - Number(b.id)) * e.order),
      style: { width: view === "queue" ? "30%" : "34%" },
      body: (r) => (
        <div>
          <div className="hd-no">
            {r.no}
            {/* raised date (the time is in the ticket) */}
            {r.raisedOn && (
              <span className="hd-raised"> - {r.raisedOn.slice(0, 11)}</span>
            )}
          </div>
          <div className="hd-title">{r.title}</div>
          {r.category && <div className="hd-sub">{r.category}</div>}
        </div>
      ),
    },
    view === "queue"
      ? {
          header: "Raised By",
          field: "raisedBy",
          sortable: true,
          style: { width: "16%" },
          body: (r) => (
            <div>
              <div>{r.raisedBy}</div>
              <div className="hd-sub">
                {[r.raisedDept, r.raisedDesig].filter(Boolean).join(" - ") ||
                  "-"}
              </div>
            </div>
          ),
        }
      : {
          header: "Raised To",
          field: "desk",
          sortable: true,
          style: { width: "15%" },
        },
    {
      header: "Priority",
      field: "priority",
      sortable: true,
      sortFunction: (e) => {
        const rank = { U: 0, H: 1, M: 2, L: 3 };
        return [...e.data].sort(
          (a, b) =>
            ((rank[a.priority] ?? 9) - (rank[b.priority] ?? 9)) * e.order,
        );
      },
      style: { width: "10%" },
      body: (r) => <PriorityTag code={r.priority} text={r.priorityText} />,
    },
    {
      header: "Status",
      field: "statusText",
      sortable: true,
      style: { width: "13%" },
      body: (r) => (
        <div>
          <StatusBadge t={r} />
          {r.rating && (
            <div className="mt-1">
              <Stars value={r.rating} />
            </div>
          )}
        </div>
      ),
    },
    {
      header: "Assigned To",
      field: "assignedTo",
      sortable: true,
      style: { width: "14%" },
      body: (r) =>
        r.assignedTo ? (
          <span>
            {r.assignedTo}
            {view === "queue" && r.isMineToWork && (
              <span className="hd-mine-tag">You</span>
            )}
          </span>
        ) : (
          <span className="text-muted">Not yet</span>
        ),
    },
    {
      // Last change (raised, reply, note, assign, status...): the list comes last changed first.
      header: "Updated / Due",
      field: "updatedIso",
      sortable: true,
      style: { width: "15%" },
      body: (r) => (
        <div>
          <div className="text-nowrap">{r.updatedOn || r.raisedOn}</div>
          {OPEN.includes(r.status) && r.dueOn && (
            <div className={`hd-sub${r.overdue ? " hd-over" : ""}`}>
              {r.overdue ? "Overdue since " : "Due "}
              {r.dueOn}
            </div>
          )}
        </div>
      ),
    },
  ];

  const tabs = [
    { key: "mine", label: "My Tickets" },
    ...(hasQueue ? [{ key: "queue", label: "Helpdesk Queue" }] : []),
  ];

  return (
    <div className="hd-page" data-sdl-tip /* the ePortal tooltip for every title="" on the page */>
      <div className="page-header">
        <div className="page-title">
          <h4>Helpdesk</h4>
          <h6>
            Raise a ticket to a department and follow it until it is solved
          </h6>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <BreadcrumbNav
            items={[
              { text: "Home", link: "/eportal/dashboard" },
              { text: "My Activities" },
              { text: "Helpdesk" },
            ]}
          />
        </div>
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          {/* Inside the card, top-right: on the tabs' line, above the tab content's border */}
          <div className="hd-tabs-wrap">
            <button
              type="button"
              className="btn btn-primary hd-card-action"
              onClick={() => setRaising(true)}
              disabled={!data}
            >
              <i className="ti ti-plus me-1" aria-hidden="true" />
              New Ticket
            </button>
            <SDLTabsComponent
              tabs={tabs}
              selectedTab={view}
              onTabChange={changeView}
            >
              <div className="hd-tiles mt-3">
                {tiles.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`hd-tile${tile === t.key ? " is-active" : ""}`}
                    style={{ "--hd-c": t.color }}
                    onClick={() => setTile(tile === t.key ? null : t.key)}
                    aria-pressed={tile === t.key}
                    title={
                      tile === t.key
                        ? "Show all tickets"
                        : `Show only: ${t.label.toLowerCase()}`
                    }
                  >
                    <i className={`ti ${t.icon}`} aria-hidden="true" />
                    <span>
                      <span className="hd-tile-num">
                        {loading ? "…" : counts[t.key] || 0}
                      </span>
                      <span className="hd-tile-lbl">{t.label}</span>
                    </span>
                  </button>
                ))}
              </div>

              <div className="row g-2 align-items-center mb-3">
                <div className="col-xl-3 col-lg-4 col-md-6 col-12">
                  <SDLSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search ticket, subject, person..."
                    className="mb-0"
                  />
                </div>
                <div className="col-xl-2 col-lg-3 col-md-6 col-12">
                  <SDLReactSelect
                    value={status}
                    options={data?.statuses || []}
                    onChange={(v) => setStatus(v)}
                    placeholder="All statuses"
                  />
                </div>
                <div className="col-auto hd-dates">
                  <span className="hd-dates-lbl">Raised</span>
                  <div className="hd-range">
                    <SDLReactSelect
                      value={range}
                      options={RANGES}
                      onChange={(v) => changeRange(v || "any")}
                      isClearable={false}
                    />
                  </div>
                  <div className="hd-date" title="Raised from (leave empty for no limit)">
                    <SDLCalendar
                      name="hdFrom"
                      value={dateFrom ? isoToDate(dateFrom) : null}
                      onChange={changeFrom}
                      allowAllDates
                      showHolidays={false}
                      maxDate={new Date()}
                    />
                  </div>
                  <span className="hd-dates-lbl">to</span>
                  <div className="hd-date" title="Raised to (leave empty for no limit)">
                    <SDLCalendar
                      name="hdTo"
                      value={dateTo ? isoToDate(dateTo) : null}
                      onChange={changeTo}
                      allowAllDates
                      showHolidays={false}
                      minDate={dateFrom ? isoToDate(dateFrom) : undefined}
                      maxDate={new Date()}
                    />
                  </div>
                </div>
                <div className="col-auto ms-auto">
                  <ResetButton onClick={reset} disabled={loading} />
                </div>
              </div>

              <div className="company-policies-table">
                <SDLDataTable
                  key={`${view}|${tile}|${status}|${search}|${dateFrom}|${dateTo}`}
                  data={filtered}
                  columns={columns}
                  onRowClick={(e) => setOpenId(e.data.id)}
                  loading={loading}
                  emptyMessage={
                    loading
                      ? " "
                      : rows.length
                        ? "No tickets match."
                        : dateFrom || dateTo
                          ? "No tickets raised in these dates."
                          : view === "mine"
                          ? "You have not raised any tickets. Use New Ticket to raise one."
                          : "No tickets in this period."
                  }
                  className="company-policies-grid hd-grid"
                  tableStyle={{ width: "100%", tableLayout: "fixed" }}
                  removableSort
                  paginator
                  rows={10}
                />
              </div>
              <p className="hd-foot">
                <i className="ti ti-info-circle me-1" aria-hidden="true" />
                {datesText && <strong className="me-1">{datesText}</strong>}
                {view === "mine"
                  ? `A resolved ticket closes by itself after ${data?.limits?.autoCloseDays || 3} working days if you do not confirm or reopen it.`
                  : !datesText &&
                    `Any date: all open and resolved tickets, and closed / cancelled ones raised in the last ${QUEUE_CLOSED_DAYS / 30} months.`}
              </p>
            </SDLTabsComponent>
          </div>
        </div>
      </div>

      {raising && data && (
        <HelpdeskNewTicketModal
          isAdmin={Boolean(data.roles?.admin)}
          desks={data.desks}
          categories={data.categories}
          priorities={data.priorities}
          dueHours={data.dueHours}
          limits={data.limits}
          onClose={() => setRaising(false)}
          onSaved={(saved) => {
            setRaising(false);
            if (view !== "mine") changeView("mine");
            else reload();
            if (saved?.id) setOpenId(saved.id);
          }}
        />
      )}

      {openId && (
        <HelpdeskTicketModal
          ticketId={openId}
          onClose={() => setOpenId(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
};

export default Helpdesk;
