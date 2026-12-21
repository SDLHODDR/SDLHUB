import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import ExportExcelButton from "../../../../shared/components/buttons/ExportExcelButton";
import Badge from "../../../../shared/components/Badge";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { isoToDate, toISODate } from "../../../../shared/utils/formatUtils";
import { exportLoginReport, getLoginReport, getLoginReportOptions } from "../../services/loginReportService";
import EportalPageLoader from "../loader/EportalPageLoader";
import { DeviceCell, DeviceText } from "./DeviceCell";
import OnlineNow from "./OnlineNow";
import "../../assets/css/wideContentPages.css";
import "./loginReport.css";

const TITLE = "User Login Report";
const LOAD_FAILED = "Unable to load the login report.";
const EXPORT_FAILED = "Unable to export the login report.";
const DEFAULT_DAYS = 7; // the report opens on the last week
const FALLBACK_MAX_DAYS = 92;

const isoDaysAgo = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toISODate(d);
};

const defaultFilters = () => ({
  from: isoDaysAgo(DEFAULT_DAYS - 1),
  to: toISODate(new Date()),
  status: "ALL",
  emp: "",
});

const num = (n) => Number(n || 0).toLocaleString("en-IN");

const STATUS_BADGE = {
  Y: "bg-success",
  N: "bg-danger",
  C: "bg-warning text-dark",
  S: "bg-primary",
  O: "bg-secondary",
  T: "bg-dark",
  R: "bg-info text-dark",
  E: "bg-light text-dark",
};

const PORTALS = [
  { key: "eportal", label: "ePortal" },
  { key: "epp", label: "EPP" },
  { key: "sfm", label: "SFM" },
  { key: "hrms", label: "HRMS" },
];
const PORTAL_LABEL = { eportal: "ePortal", epp: "EPP", sfm: "SFM", hrms: "HRMS", none: "Not recorded" };

const END_BADGE = {
  logout: { text: "Logged out", className: "bg-success" },
  timeout: { text: "Timed out", className: "bg-warning text-dark" },
  open: { text: "Open", className: "bg-info text-dark" },
  unclosed: { text: "Not closed", className: "bg-light text-dark" },
};

/** "2h 05m" / "12m" / "-" from seconds. */
const dur = (seconds) => {
  if (!seconds) return "-";
  const m = Math.floor(seconds / 60);
  if (m === 0) return "<1m";
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
};

/* Time per portal as one thin bar (shares of the time used). */
const PortalBar = ({ portals }) => {
  const total = Object.values(portals || {}).reduce((a, b) => a + b, 0);
  if (!total) return <span className="text-muted">-</span>;
  return (
    <div className="lr-bar" title={Object.entries(portals).filter(([, v]) => v).map(([k, v]) => `${PORTAL_LABEL[k]} ${dur(v)}`).join(" · ")}>
      {Object.entries(portals).map(([k, v]) =>
        v ? <span key={k} className={`lr-bar-seg lr-p-${k}`} style={{ width: `${(v / total) * 100}%` }} /> : null
      )}
    </div>
  );
};

/* One session: login, each portal opened, and the end. Shown under its row in Sessions. */
const SessionTimeline = ({ s, onClose }) => (
  <div className="lr-timeline">
    <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
      <h6 className="mb-0 me-auto">
        Timeline:{" "}
        {s.empName || s.empCode} · {s.loginOn}
      </h6>
      <button type="button" className="btn-close custom-btn-close p-0" onClick={onClose} aria-label="Close" title="Close">
        <i className="ti ti-x" />
      </button>
    </div>
    <ol className="lr-steps">
      <li>
        <span className="lr-step-at">{s.loginOn.slice(-8)}</span>
        <span className="lr-step-what">
          Logged in from {s.ip || "an unknown address"}
          {s.device && (
            <span className="text-muted">
              {" "}· {s.device}, {[s.os, s.browser].filter(Boolean).join(", ")}
            </span>
          )}
        </span>
      </li>
      {s.path.map((step, i) => (
        <li key={`${step.portal}-${i}`}>
          <span className="lr-step-at">{step.at}</span>
          <span className="lr-step-what">
            <span className={`lr-dot lr-p-${step.portal}`} aria-hidden="true" /> Opened {PORTAL_LABEL[step.portal]}
            {step.duration && <span className="text-muted"> · {step.duration}</span>}
          </span>
        </li>
      ))}
      {s.path.length === 0 && (
        <li>
          <span className="lr-step-at" />
          <span className="lr-step-what text-muted">Portals not recorded for this login</span>
        </li>
      )}
      <li>
        <span className="lr-step-at">{s.endOn ? s.endOn.slice(-8) : ""}</span>
        <span className="lr-step-what">
          {s.endType === "logout" && "Logged out"}
          {s.endType === "timeout" && "Last activity (then timed out)"}
          {s.endType === "open" && "No end yet: still in use, or the browser was closed"}
          {s.endType === "unclosed" && "No end recorded (older data)"}
          {s.seconds !== null && <span className="text-muted"> · {s.duration} in all</span>}
        </span>
      </li>
    </ol>
  </div>
);

const validate = (f, maxDays) => {
  const errors = {};
  if (!f.from) errors.from = "Please select the From Date.";
  if (!f.to) errors.to = "Please select the To Date.";
  if (f.from && f.to && f.from > f.to) errors.to = "To Date cannot be before From Date.";
  if (f.from && f.to && f.from <= f.to) {
    const days = Math.round((isoToDate(f.to) - isoToDate(f.from)) / 86400000) + 1;
    if (days > maxDays) errors.to = `Please choose at most ${maxDays} days.`;
  }
  const emp = f.emp.trim();
  if (emp && !/^\d+$/.test(emp) && emp.length < 2) errors.emp = "Enter an employee code or at least 2 letters of the name.";
  return errors;
};

const matches = (row, query, fields) => {
  if (!query) return true;
  const q = query.toLowerCase();
  return fields.some((f) => String(row[f] ?? "").toLowerCase().includes(q));
};

/*
 * ePortal > Reports > User Login Report: logins, failed attempts, logouts and password resets
 * of SDL Hub (SDL_USER_LOGIN_LOG, from SDL Hub's first day) for a date range: sessions with the
 * time per portal, by employee, every entry, and the active
 * employees who did not log in. The status filter applies to the entries.
 */
const LoginReport = () => {
  const [options, setOptions] = useState(null);
  const [filters, setFilters] = useState(defaultFilters);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [tab, setTab] = useState("sessions");
  const [openSession, setOpenSession] = useState(null); // session id shown with its timeline
  const [search, setSearch] = useState("");
  const formRef = useRef(null);
  const controllerRef = useRef(null);

  const portalHome = `/${getPortalFromPath(window.location.pathname).key}/dashboard`;
  const maxDays = options?.maxDays || FALLBACK_MAX_DAYS;

  const load = useCallback(async (f) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    try {
      const res = await getLoginReport(f, controller.signal);
      if (!res?.status) throw new Error(res?.message || LOAD_FAILED);
      setResult({ ...res.data, filters: f });
    } catch (error) {
      if (controller.signal.aborted || error?.cancelled) return;
      if (error?.status === 403) {
        setAccessError(error.data?.message || "You do not have access to this report.");
      } else if (error?.status === 400 && error.data?.errors) {
        setErrors(error.data.errors);
        focusFirstInvalid(formRef.current);
      } else {
        handleError(error, { context: TITLE, fallback: LOAD_FAILED });
      }
      setResult(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getLoginReportOptions()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || LOAD_FAILED);
        if (!active) return;
        const start = defaultFilters();
        setOptions(res.data);
        setFilters(start);
        load(start);
      })
      .catch((error) => {
        if (!active) return;
        if (error?.status === 403) {
          setAccessError(error.data?.message || "You do not have access to this report.");
        } else {
          handleError(error, { context: TITLE, fallback: LOAD_FAILED });
        }
        setOptions({ statuses: [], maxDays: FALLBACK_MAX_DAYS });
      });
    return () => {
      active = false;
      controllerRef.current?.abort();
    };
  }, [load]);

  const setField = (name, value) => {
    setFilters((current) => ({ ...current, [name]: value }));
    setErrors((current) => (current[name] ? { ...current, [name]: "" } : current));
  };

  const showData = () => {
    const found = validate(filters, maxDays);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      focusFirstInvalid(formRef.current);
      return;
    }
    load({ ...filters, emp: filters.emp.trim() });
  };

  const reset = () => {
    const start = defaultFilters();
    setFilters(start);
    setErrors({});
    setSearch("");
    load(start);
  };

  const doExport = async () => {
    if (!result) return;
    setExporting(true);
    try {
      await exportLoginReport(result.filters); // the report on screen
    } catch (error) {
      handleError(error, { context: TITLE, fallback: EXPORT_FAILED });
    } finally {
      setExporting(false);
    }
  };

  /* ---------------- data ---------------- */
  const sessions = useMemo(
    () => (result?.sessions || []).filter((r) => matches(r, search, ["empCode", "empName", "department", "ip", "loginOn", "device", "os", "browser"])),
    [result, search]
  );
  const employees = useMemo(
    () => (result?.employees || []).filter((r) => matches(r, search, ["empCode", "empName", "department", "lastIp", "lastDevice"])),
    [result, search]
  );
  const attempts = useMemo(
    () => (result?.attempts || []).filter((r) => matches(r, search, ["empCode", "empName", "department", "statusText", "ip", "device"])),
    [result, search]
  );
  const notLoggedIn = useMemo(
    () => (result?.notLoggedIn || []).filter((r) => matches(r, search, ["empCode", "empName", "department"])),
    [result, search]
  );

  const totals = result?.totals;
  const hasNotLoggedIn = Array.isArray(result?.notLoggedIn);
  // Time per portal exists only for logins after portal tracking went live.
  const hasPortalData = !!totals && PORTALS.some((p) => totals.portals?.[p.key] > 0);

  const tabs = [
    { key: "sessions", label: `Sessions (${num(result?.sessionsTotal)})` },
    { key: "employees", label: `By Employee (${num(result?.employees?.length)})` },
    { key: "attempts", label: `All Entries (${num(result?.attemptsTotal)})` },
    ...(hasNotLoggedIn ? [{ key: "notLoggedIn", label: `Not Logged In (${num(result.notLoggedIn.length)})` }] : []),
  ];
  const activeTab = tabs.some((t) => t.key === tab) ? tab : tabs[0]?.key || "employees";

  const who = (r) => (
    <div className="lr-who">
      <span className="lr-name">{r.empName || <span className="text-muted">Not in employee list</span>}</span>
      <span className="lr-code">
        {r.empCode}
        {r.empName && r.active === false && <span className="lr-left"> · left</span>}
      </span>
    </div>
  );

  const employeeColumns = [
    { field: "empName", header: "Employee", sortable: true, body: who },
    { field: "department", header: "Department", sortable: true, body: (r) => r.department || "-" },
    { field: "logins", header: "Logins", sortable: true, className: "text-end" },
    { field: "days", header: "Days", sortable: true, className: "text-end" },
    { field: "seconds", header: "Time Used", sortable: true, className: "lr-col-time", headerClassName: "lr-col-time", body: (r) => dur(r.seconds) },
    ...(hasPortalData ? PORTALS : []).map((p) => ({
      field: `portals.${p.key}`,
      header: p.label,
      sortable: true,
      className: "text-end",
      body: (r) => dur(r.portals?.[p.key]),
    })),
    {
      field: "failed",
      header: "Failed",
      sortable: true,
      className: "text-end",
      body: (r) => (r.failed ? <span className="lr-failed">{r.failed}</span> : 0),
    },
    { field: "resets", header: "Resets", sortable: true, className: "text-end" },
    { field: "lastLoginSort", header: "Last Login", sortable: true, body: (r) => r.lastLogin || "-" },
    { field: "lastIp", header: "Last IP", body: (r) => r.lastIp || "-" },
    ...(result?.hasDevices ? [{ field: "lastDevice", header: "Last Device", body: (r) => <DeviceText text={r.lastDevice} /> }] : []),
  ];

  const attemptColumns = [
    { field: "date", header: "Date", body: (r) => r.date },
    { field: "time", header: "Time" },
    { field: "empName", header: "Employee", body: who },
    { field: "department", header: "Department", body: (r) => r.department || "-" },
    {
      field: "statusText",
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={STATUS_BADGE[r.status] || "bg-light text-dark"} />,
    },
    { field: "ip", header: "IP Address", body: (r) => r.ip || "-" },
    ...(result?.hasDevices ? [{ field: "device", header: "Device", body: (r) => <DeviceText text={r.device} /> }] : []),
  ];

  const sessionColumns = [
    {
      key: "expand",
      header: "",
      style: { width: "36px" },
      body: (r) => (
        <i className={`ti ti-chevron-${r.id === openSession ? "down" : "right"} lr-expand-icon`} aria-hidden="true" />
      ),
    },
    { field: "empName", header: "Employee", body: who },
    { field: "loginSort", header: "Login", sortable: true, body: (r) => r.loginOn },
    { field: "ip", header: "IP Address", body: (r) => r.ip || "-" },
    ...(result?.hasDevices ? [{ field: "device", header: "Device", body: (r) => <DeviceCell device={r.device} os={r.os} browser={r.browser} /> }] : []),
    {
      field: "endType",
      header: "Ended",
      body: (r) => (
        <div className="lr-end">
          <Badge text={END_BADGE[r.endType].text} className={END_BADGE[r.endType].className} />
          {r.endOn && <span className="lr-end-at">{r.endOn}</span>}
        </div>
      ),
    },
    { field: "seconds", header: "Time Used", sortable: true, className: "lr-col-time", headerClassName: "lr-col-time", body: (r) => (r.seconds === null ? "-" : r.duration) },
    ...(hasPortalData ? [{ header: "Portals", body: (r) => <PortalBar portals={r.portals} /> }] : []),
    ...(hasPortalData ? PORTALS : []).map((p) => ({
      field: `portals.${p.key}`,
      header: p.label,
      className: "text-end",
      body: (r) => (r.seconds === null ? "-" : dur(r.portals?.[p.key])),
    })),
  ];

  const notLoggedInColumns = [
    { field: "empName", header: "Employee", sortable: true, body: who },
    { field: "department", header: "Department", sortable: true, body: (r) => r.department || "-" },
    {
      field: "lastLoginSort",
      header: "Last Login (ever)",
      sortable: true,
      body: (r) => r.lastLogin || <span className="text-muted">Never</span>,
    },
  ];

  const busy = !options || loading || exporting;

  if (accessError) {
    return (
      <>
        <div className="page-header">
          <div className="page-title"><h4>{TITLE}</h4></div>
          <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "Reports" }, { text: TITLE }]} />
        </div>
        <div className="card eportal-wide-card">
          <div className="card-body text-danger">{accessError}</div>
        </div>
      </>
    );
  }

  return (
    <>
      {busy && <EportalPageLoader />}
      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>{TITLE}</h4>
          </div>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "Reports" }, { text: TITLE }]} />
      </div>

      <div className="card eportal-wide-card login-report">
        <div className="card-body">
          {options && <OnlineNow />}

          <div className="row g-3 align-items-start" ref={formRef}>
            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">
                From Date <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                name="fromDate"
                value={isoToDate(filters.from)}
                onChange={(d) => setField("from", toISODate(d) || "")}
                className={`datepickers customdatePics ${errors.from ? "p-invalid" : ""}`}
                allowAllDates
                maxDate={new Date()}
              />
              {errors.from && <div className="invalid-feedback d-block">{errors.from}</div>}
            </div>
            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">
                To Date <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                name="toDate"
                value={isoToDate(filters.to)}
                onChange={(d) => setField("to", toISODate(d) || "")}
                className={`datepickers customdatePics ${errors.to ? "p-invalid" : ""}`}
                allowAllDates
                minDate={filters.from ? isoToDate(filters.from) : undefined}
                maxDate={new Date()}
              />
              {errors.to && <div className="invalid-feedback d-block">{errors.to}</div>}
            </div>
                        <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">Status</label>
              <SDLReactSelect
                value={filters.status}
                options={options?.statuses || []}
                onChange={(v) => setField("status", v || "ALL")}
                isDisabled={busy}
              />
            </div>
            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label" htmlFor="lr-emp">Employee</label>
              <input
                id="lr-emp"
                type="text"
                maxLength={60}
                className={`form-control ${errors.emp ? "is-invalid" : ""}`}
                value={filters.emp}
                placeholder="Code or name"
                onChange={(e) => setField("emp", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && showData()}
              />
              {errors.emp && <div className="invalid-feedback d-block">{errors.emp}</div>}
            </div>
            <div className="col-12 col-lg-2 d-flex flex-wrap gap-2 lr-actions">
              <button type="button" className="btn btn-primary text-nowrap" onClick={showData} disabled={busy}>
                Show Data
              </button>
              <button type="button" className="btn btn-light text-nowrap" onClick={reset} disabled={busy}>
                Reset
              </button>
            </div>
          </div>

          {result && totals && (
            <>
              <div className="lr-kpis">
                <div className="lr-kpi">
                  <span className="lr-kpi-label">Employees logged in</span>
                  <span className="lr-kpi-value">
                    {num(totals.users)}
                    {hasNotLoggedIn && <small> of {num(result.activeCount)} active</small>}
                  </span>
                </div>
                <>
                    <div className="lr-kpi">
                      <span className="lr-kpi-label">Sessions</span>
                      <span className="lr-kpi-value">{num(totals.sessions)}</span>
                    </div>
                    <div className="lr-kpi">
                      <span className="lr-kpi-label">Time used</span>
                      <span className="lr-kpi-value">
                        {dur(totals.seconds)}
                        {totals.avgSeconds > 0 && <small> · avg {dur(totals.avgSeconds)}</small>}
                      </span>
                    </div>
                </>
                <div className={`lr-kpi ${totals.failed ? "lr-kpi--warn" : ""}`}>
                  <span className="lr-kpi-label">Failed attempts</span>
                  <span className="lr-kpi-value">{num(totals.failed)}</span>
                </div>
                <div className="lr-kpi">
                  <span className="lr-kpi-label">Password resets</span>
                  <span className="lr-kpi-value">{num(totals.resets)}</span>
                </div>
                {hasNotLoggedIn && (
                  <div className="lr-kpi">
                    <span className="lr-kpi-label">Active, not logged in</span>
                    <span className="lr-kpi-value">{num(result.notLoggedIn.length)}</span>
                  </div>
                )}
              </div>

              <details className="lr-help">
                <summary>How to read this report</summary>
                <ul>
                  <li>
                    <b>Sessions</b>: one row per login. It shows when the user logged in and from which IP address,
                    the device and browser (desktop / mobile / tablet, operating system, browser), when the session ended and
                    how, and the time used in between. An IP address shows the network (office, mobile data, home),
                    not the person.
                  </li>
                  <li>
                    <b>Ended</b>: <i>Logged out</i> = the user clicked Logout. <i>Timed out</i> = no activity for 15
                    minutes or the browser was closed; the time shown is the last activity. <i>Open</i> = still in
                    use, or the browser was closed and the user has not logged in again yet. <i>Not closed</i> =
                    older logins, when time-outs were not yet recorded: their time is not known.
                  </li>
                  <li>
                    <b>Time per portal</b> (ePortal, EPP, SFM, HRMS): counted from each portal the user opens until
                    the next one or the end of the session. Click a session to see its timeline.
                  </li>
                  <li>
                    <b>By Employee</b>: the totals of each person. <b>All Entries</b>: every login, failed attempt,
                    portal opened, logout and password reset. <b>Not Logged In</b>: active employees with no login in
                    these dates.
                  </li>
                </ul>
              </details>

              {result.beforeHub && (
                <div className="lr-note mt-2 mb-0">
                  {result.hubStartText
                    ? `SDL Hub logins are recorded from ${result.hubStartText}. Earlier dates are from the old apps and are not included.`
                    : "No SDL Hub login has been recorded yet."}
                </div>
              )}

              {!hasPortalData && totals.sessions > 0 && (
                <div className="lr-note mt-2 mb-0">
                  Time per portal (ePortal, EPP, SFM, HRMS) is recorded from the day the portal tracking update is
                  live. Logins in these dates were before that, so only their total time is shown.
                </div>
              )}

              {totals.seconds > 0 && hasPortalData && (
                <div className="lr-portals">
                  <span className="lr-kpi-label">Time per portal</span>
                  <div className="lr-portals-row">
                    {[...PORTALS, { key: "none", label: "Not recorded" }].map((p) =>
                      totals.portals[p.key] > 0 || p.key !== "none" ? (
                        <div key={p.key} className="lr-portal">
                          <span className={`lr-dot lr-p-${p.key}`} aria-hidden="true" />
                          <span className="lr-portal-name">{p.label}</span>
                          <span className="lr-portal-time">{dur(totals.portals[p.key])}</span>
                        </div>
                      ) : null
                    )}
                  </div>
                  <PortalBar portals={totals.portals} />
                </div>
              )}

              <div className="mt-3">
                <SDLTabsComponent tabs={tabs} selectedTab={activeTab} onTabChange={setTab}>
                  <div className="d-flex flex-wrap align-items-center gap-2 my-3">
                    <div className="lr-search">
                      <SDLSearch value={search} onChange={setSearch} placeholder="Search in this list" />
                    </div>
                    <span className="text-muted small me-auto">
                      SDL Hub · {isoToDate(result.from)?.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                      {" to "}
                      {isoToDate(result.to)?.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                    </span>
                    <ExportExcelButton onClick={doExport} busy={exporting} disabled={busy} />
                  </div>

                  {activeTab === "sessions" && (
                    <>
                      {result.sessionsCut && (
                        <div className="lr-note">
                          Showing the latest {num(result.sessions.length)} of {num(result.sessionsTotal)} sessions.
                          Choose a shorter range or an employee to see the rest; Export Excel has up to 60,000.
                        </div>
                      )}
                      <SDLDataTable
                        data={sessions}
                        columns={sessionColumns}
                        dataKey="id"
                        emptyMessage="No logins in this range"
                        rows={25}
                        rowsPerPageOptions={[25, 50, 100]}
                        removableSort
                        tableStyle={{ minWidth: hasPortalData ? "1150px" : "850px" }}
                        onRowClick={(e) => setOpenSession((cur) => (cur === e.data.id ? null : e.data.id))}
                        rowClassName={(r) => (r.id === openSession ? "lr-row-selected" : "")}
                        // The timeline opens right under the clicked row
                        expandedRows={openSession !== null ? { [openSession]: true } : {}}
                        onRowToggle={(e) => setOpenSession(Object.keys(e.data || {}).map(Number).find((k) => k !== openSession) ?? null)}
                        rowExpansionTemplate={(r) => <SessionTimeline s={r} onClose={() => setOpenSession(null)} />}
                      />
                      <p className="lr-foot">
                        Click a session to see its timeline under it. Time used runs from the login to the logout, or to the
                        last activity when the session timed out. &quot;Open&quot;: still in use, or the browser was
                        closed (the end is written at the next login). &quot;Not closed&quot; and &quot;Not
                        recorded&quot;: older logins, from before the portals and time-outs were logged.
                      </p>
                    </>
                  )}

                  {activeTab === "employees" && (
                    <SDLDataTable
                      data={employees}
                      columns={employeeColumns}
                      dataKey="empCode"
                      emptyMessage="No logins in this range"
                      removableSort
                      tableStyle={{ minWidth: "950px" }}
                    />
                  )}

                  {activeTab === "attempts" && (
                    <>
                      {result.attemptsCut && (
                        <div className="lr-note">
                          Showing the latest {num(result.attempts.length)} of {num(result.attemptsTotal)} entries.
                          Choose a shorter range or a status to see the rest; Export Excel has up to 60,000.
                        </div>
                      )}
                      <SDLDataTable
                        data={attempts}
                        columns={attemptColumns}
                        dataKey="id"
                        emptyMessage="No entries"
                        rows={25}
                        rowsPerPageOptions={[25, 50, 100]}
                        tableStyle={{ minWidth: "950px" }}
                      />
                    </>
                  )}

                  {activeTab === "notLoggedIn" && hasNotLoggedIn && (
                    <>
                      <div className="lr-note">
                        Active employees with no SDL Hub login in this range, never
                        logged in first.
                      </div>
                      <SDLDataTable
                        data={notLoggedIn}
                        columns={notLoggedInColumns}
                        dataKey="empCode"
                        emptyMessage="Everyone logged in"
                        removableSort
                        tableStyle={{ minWidth: "700px" }}
                      />
                    </>
                  )}
                </SDLTabsComponent>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default LoginReport;
