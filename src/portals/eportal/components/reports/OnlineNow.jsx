import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { getOnlineUsers } from "../../services/loginReportService";
import { DeviceCell } from "./DeviceCell";

/*
 * Reports > User Login Report: who is logged in to SDL Hub right now, and in which portal.
 * Read from the live sessions on the server (loginReport.php ?online=1), refreshed every minute.
 */

const REFRESH_MS = 60000;
const LOAD_FAILED = "Unable to load who is online.";
const PORTAL_ORDER = ["eportal", "epp", "sfm", "hrms", "none"];
const PORTAL_BADGE = {
  eportal: "bg-primary",
  epp: "bg-success",
  sfm: "bg-warning text-dark",
  hrms: "bg-info text-dark",
  none: "bg-light text-dark",
};

const idleText = (s) => {
  const m = Math.floor((s || 0) / 60);
  return m < 1 ? "Just now" : `${m} min ago`;
};

const OnlineNow = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [portal, setPortal] = useState(""); // filter: a portal key, or "" for all
  const [search, setSearch] = useState("");
  const abortRef = useRef(null);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      // eportalRequest returns the response body: { status, message, data }
      const res = await getOnlineUsers(controller.signal);
      if (!res?.status) throw new Error(res?.message || LOAD_FAILED);
      setData(res.data);
    } catch (err) {
      if (controller.signal.aborted || err?.cancelled) return;
      handleError(err, { context: "Online now", fallback: LOAD_FAILED });
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    // Refresh while the tab is visible
    const timer = setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [load]);

  const users = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.users || []).filter(
      (u) =>
        (!portal || u.portal === portal) &&
        (!q ||
          [u.empCode, u.empName, u.department, u.ip, u.device, u.os, u.browser, data.portals?.[u.portal]]
            .some((v) => String(v || "").toLowerCase().includes(q)))
    );
  }, [data, portal, search]);

  const columns = [
    { field: "empCode", header: "Emp Code", sortable: true },
    { field: "empName", header: "Name", sortable: true, body: (r) => r.empName || <span className="text-muted">-</span> },
    { field: "department", header: "Department", sortable: true, body: (r) => r.department || "-" },
    {
      field: "portal",
      header: "In Portal",
      sortable: true,
      body: (r) => <Badge className={PORTAL_BADGE[r.portal] || "bg-light text-dark"} text={data.portals?.[r.portal] || r.portal} />,
    },
    { field: "loginSort", header: "Logged In At", sortable: true, body: (r) => r.loginOn || "-" },
    { field: "loggedIn", header: "For", body: (r) => r.loggedIn || "-" },
    { field: "idleSeconds", header: "Last Active", sortable: true, body: (r) => idleText(r.idleSeconds) },
    { field: "ip", header: "IP Address", body: (r) => r.ip || "-" },
    ...(data?.hasDevices
      ? [{ field: "device", header: "Device", body: (r) => <DeviceCell device={r.device} os={r.os} browser={r.browser} /> }]
      : []),
  ];

  const by = data?.byPortal || {};

  return (
    <div className="lr-online">
      <div className="lr-online-bar">
        <span className="lr-online-dot" aria-hidden="true" />
        <span className="lr-online-count" title={data ? `Logged in to SDL Hub and used it in the last ${data.idleMinutes} minutes` : undefined}>
          <strong>{data ? data.count : "…"}</strong> {data?.count === 1 ? "user" : "users"} online now
          {data && <span className="lr-online-sub">logged in and used in the last {data.idleMinutes} min</span>}
        </span>
        {data && (
          <span className="lr-online-portals">
            {PORTAL_ORDER.filter((k) => by[k] || k !== "none").map((k) => (
              <button
                key={k}
                type="button"
                className={`lr-online-chip ${portal === k ? "active" : ""}`}
                onClick={() => {
                  setPortal((cur) => (cur === k ? "" : k));
                  setOpen(true);
                }}
                title={`Show who is in ${data.portals?.[k] || k}`}
              >
                {data.portals?.[k] || k} <strong>{by[k] || 0}</strong>
              </button>
            ))}
            <span className="lr-online-sub ms-1">{data.activeNow} of them active in the last 5 min</span>
          </span>
        )}
        <span className="lr-online-actions">
          {data && <span className="lr-online-sub">Updated {data.asOf.slice(-8, -3)}</span>}
          <button
            type="button"
            className="lr-online-btn lr-online-btn-icon"
            onClick={load}
            disabled={loading}
            title="Refresh now (it also refreshes every minute)"
            aria-label="Refresh"
          >
            <i className={`ti ti-refresh ${loading ? "lr-spin" : ""}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`lr-online-btn lr-online-btn-main ${open ? "open" : ""}`}
            onClick={() => setOpen((o) => !o)}
            disabled={!data}
            aria-expanded={open}
          >
            <i className="ti ti-users" aria-hidden="true" />
            {open ? "Hide list" : "Show who is online"}
            <i className={`ti ti-chevron-${open ? "up" : "down"}`} aria-hidden="true" />
          </button>
        </span>
      </div>

      {open && data && (
        <div className="lr-online-list">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <div className="lr-search">
              <SDLSearch value={search} onChange={setSearch} placeholder="Search online users" />
            </div>
            {portal && (
              <button type="button" className="btn btn-sm btn-light" onClick={() => setPortal("")}>
                {data.portals?.[portal]} only <i className="ti ti-x" aria-hidden="true" />
              </button>
            )}
          </div>
          <SDLDataTable
            data={users}
            columns={columns}
            dataKey="empCode"
            emptyMessage={portal ? `Nobody in ${data.portals?.[portal]} right now` : "Nobody is logged in right now"}
            rows={25}
            rowsPerPageOptions={[25, 50, 100]}
            removableSort
            tableStyle={{ minWidth: "1000px" }}
          />
          <p className="lr-foot">
            Online: logged in and used SDL Hub in the last {data.idleMinutes} minutes (after that the session times
            out). &quot;In Portal&quot; is the portal open in their browser now. Refreshes every minute.
          </p>
        </div>
      )}
    </div>
  );
};

export default OnlineNow;
