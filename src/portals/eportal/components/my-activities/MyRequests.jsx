import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import ResetButton from "../../../../shared/components/buttons/ResetButton";
import { notifyError } from "../../../../shared/services/alertService";
import { getMyRequests } from "../../services/myRequestsService";
import "../../assets/css/wideContentPages.css";

/*
 * My Activities > My Requests: every leave, outdoor duty, ticket booking and conference room
 * request of the logged-in employee on one page, with where each stands: who it is pending
 * with and since when, who decided it (and their remark), or what the employee still has to do.
 * Click a row for its history. Read only: requests are made and changed on their own pages.
 */

const MODULES = {
  LEAVE: { label: "Leave", icon: "ti-calendar-event", color: "#4f46e5" },
  OD: { label: "Outdoor Duty", icon: "ti-map-pin", color: "#0891b2" },
  TKT: { label: "Ticket Booking", icon: "ti-ticket", color: "#db2777" },
  CONF: { label: "Conference Room", icon: "ti-presentation", color: "#7c3aed" },
};

const STAGES = {
  ACTION: {
    label: "Needs your action",
    short: "Action needed",
    icon: "ti-hand-finger",
    color: "#d97706",
  },
  PENDING: {
    label: "Waiting for approval",
    short: "Pending",
    icon: "ti-hourglass",
    color: "#2563eb",
  },
  APPROVED: {
    label: "Approved",
    short: "Approved",
    icon: "ti-circle-check",
    color: "#059669",
  },
  REJECTED: {
    label: "Rejected",
    short: "Rejected",
    icon: "ti-circle-x",
    color: "#dc2626",
  },
  CANCELLED: {
    label: "Cancelled / closed",
    short: "Cancelled",
    icon: "ti-ban",
    color: "#6b7280",
  },
};
const TILE_STAGES = ["ACTION", "PENDING", "APPROVED", "REJECTED"];
const PERIODS = [3, 6, 12];

const stageOf = (r) => STAGES[r.stage] || STAGES.CANCELLED;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* "Pending with" / "Decided by" / what to do, for the table and the popup */
const WhereCell = ({ r }) => {
  const p = r.pendingWith;
  if (r.stage === "ACTION") {
    return (
      <div className="mr-where">
        <div className="mr-where-name text-warning-emphasis">
          <i className="ti ti-user me-1" aria-hidden="true" />
          With you
        </div>
        <div className="mr-sub">{r.action}</div>
      </div>
    );
  }
  if (p) {
    return (
      <div className="mr-where">
        <div className="mr-where-name">
          {p.type === "group" && (
            <span className="mr-group-tag">
              <i className="ti ti-users-group me-1" aria-hidden="true" />
              Team
            </span>
          )}
          {p.name || p.code}
        </div>
        {p.type === "group" && p.people?.length > 0 && (
          <div className="mr-sub">{p.people.join(", ")}</div>
        )}
        {p.type === "person" && p.dept && (
          <div className="mr-sub">{p.dept}</div>
        )}
        <div className={`mr-since${p.overdue ? " is-over" : ""}`}>
          since {p.since} · {plural(p.days, "day")}
          {p.overdue && <span className="mr-over-tag">Overdue</span>}
        </div>
      </div>
    );
  }
  if (r.decision) {
    return (
      <div className="mr-where">
        <div className="mr-sub">
          {r.stage === "REJECTED" ? "Rejected by" : "By"}
        </div>
        <div className="mr-where-name">
          {r.decision.name || r.decision.code}
        </div>
        <div className="mr-sub">{r.decision.on}</div>
      </div>
    );
  }
  return r.note ? (
    <span className="mr-sub">{r.note}</span>
  ) : (
    <span className="text-muted">-</span>
  );
};

const StatusBadge = ({ r }) => {
  const s = stageOf(r);
  return (
    <span className="mr-status" style={{ "--mr-c": s.color }}>
      <i className={`ti ${s.icon}`} aria-hidden="true" />
      {r.statusLabel}
    </span>
  );
};

const ModuleTag = ({ m }) => {
  const mod = MODULES[m] || { label: m, icon: "ti-file", color: "#475569" };
  return (
    <span className="mr-mod" style={{ "--mr-c": mod.color }}>
      <i className={`ti ${mod.icon}`} aria-hidden="true" />
      {mod.label}
    </span>
  );
};

const MyRequests = () => {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [months, setMonths] = useState(3);
  const [generatedOn, setGeneratedOn] = useState("");
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState(null); // stage filter or null = all
  const [module, setModule] = useState(null); // module filter or null = all
  const [searchQuery, setSearchQuery] = useState("");
  const [open, setOpen] = useState(null); // request shown in the details popup

  const load = useCallback(async (m) => {
    setLoading(true);
    try {
      const res = await getMyRequests(m);
      if (res?.status) {
        setRows(Array.isArray(res.data?.requests) ? res.data.requests : []);
        setGeneratedOn(res.data?.generatedOn || "");
      } else {
        setRows([]);
        notifyError(res?.message || "Unable to load your requests.");
      }
    } catch (err) {
      setRows([]);
      notifyError(err?.message || "Unable to load your requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(months); // eslint-disable-line react-hooks/set-state-in-effect
  }, [load, months]);

  const reset = () => {
    setStage(null);
    setModule(null);
    setSearchQuery("");
    if (months === 3) load(3);
    else setMonths(3);
  };

  const stageCounts = useMemo(() => {
    const c = {};
    rows.forEach((r) => (c[r.stage] = (c[r.stage] || 0) + 1));
    return c;
  }, [rows]);

  // Module chips count what the stage tile leaves listed.
  const moduleCounts = useMemo(() => {
    const c = {};
    rows.forEach((r) => {
      if (stage === null || r.stage === stage)
        c[r.module] = (c[r.module] || 0) + 1;
    });
    return c;
  }, [rows, stage]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (stage !== null && r.stage !== stage) return false;
      if (module !== null && r.module !== module) return false;
      if (!q) return true;
      return [
        r.moduleName,
        r.title,
        r.detail,
        r.purpose,
        r.statusLabel,
        r.reqOn,
        r.id,
        r.pendingWith?.name,
        r.pendingWith?.code,
        ...(r.pendingWith?.people || []),
        r.decision?.name,
        r.decision?.remarks,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [rows, stage, module, searchQuery]);

  const oldestPending = useMemo(
    () =>
      rows
        .filter((r) => r.stage === "PENDING" && r.pendingWith)
        .reduce((m, r) => Math.max(m, r.pendingWith.days || 0), 0),
    [rows],
  );

  const goTo = (r) => navigate(r.route);

  const columns = [
    {
      header: "Request",
      field: "title",
      sortable: true,
      style: { width: "27%" },
      body: (r) => (
        <div className="mr-req">
          <ModuleTag m={r.module} />
          <div className="mr-req-title">{r.title}</div>
          <div className="mr-sub">{r.detail}</div>
        </div>
      ),
    },
    {
      header: "Purpose / Reason",
      field: "purpose",
      style: { width: "20%" },
      body: (r) =>
        r.purpose ? (
          <div className="mr-purpose" title={r.purpose}>
            {r.purpose}
          </div>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      header: "Requested On",
      field: "reqYmd",
      sortable: true,
      style: { width: "12%", whiteSpace: "nowrap" },
      body: (r) => r.reqOn || "-",
    },
    {
      header: "Status",
      field: "stage",
      sortable: true,
      style: { width: "17%" },
      body: (r) => (
        <div>
          <StatusBadge r={r} />
          {r.note && r.stage !== "PENDING" && (
            <div className="mr-sub mt-1">{r.note}</div>
          )}
        </div>
      ),
    },
    {
      header: "Pending With / Decided By",
      field: "where",
      style: { width: "18%" },
      body: (r) => <WhereCell r={r} />,
    },
    {
      header: "Action",
      align: "center",
      style: { width: "90px" },
      body: (r) => (
        <div className="d-flex gap-2 justify-content-center">
          <button
            type="button"
            className="btn btn-sm btn-outline-primary sdl-icon-btn"
            title="Details and history"
            aria-label="Details and history"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(r);
            }}
          >
            <i className="ti ti-eye" />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary sdl-icon-btn"
            title={`Open the ${r.moduleName} page`}
            aria-label={`Open the ${r.moduleName} page`}
            onClick={(e) => {
              e.stopPropagation();
              goTo(r);
            }}
          >
            <i className="ti ti-external-link" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>My Requests</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: "/eportal/dashboard" },
            { text: "My Activities" },
            { text: "My Requests" },
          ]}
        />
      </div>

      {/* One tile per stage: click to list only those */}
      <div className="mr-tiles">
        {TILE_STAGES.map((k) => {
          const s = STAGES[k];
          const n = stageCounts[k] || 0;
          return (
            <button
              key={k}
              type="button"
              className={`mr-tile${stage === k ? " is-active" : ""}${k === "ACTION" && n > 0 ? " is-alert" : ""}`}
              style={{ "--mr-c": s.color }}
              onClick={() => setStage(stage === k ? null : k)}
              aria-pressed={stage === k}
              title={
                stage === k
                  ? "Show all requests"
                  : `Show only: ${s.label.toLowerCase()}`
              }
            >
              <span className="mr-tile-ico">
                <i className={`ti ${s.icon}`} aria-hidden="true" />
              </span>
              <span className="mr-tile-body">
                <span className="mr-tile-num">{loading ? "…" : n}</span>
                <span className="mr-tile-lbl">{s.label}</span>
                {k === "PENDING" && !loading && n > 0 && oldestPending > 0 && (
                  <span className="mr-tile-hint">
                    oldest {plural(oldestPending, "day")}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          <div className="mr-chips">
            <button
              type="button"
              className={`mr-chip${module === null ? " is-active" : ""}`}
              style={{ "--mr-c": "#374151" }}
              onClick={() => setModule(null)}
            >
              All{" "}
              <span className="mr-chip-n">
                {Object.values(moduleCounts).reduce((a, b) => a + b, 0)}
              </span>
            </button>
            {Object.entries(MODULES).map(([k, m]) => (
              <button
                key={k}
                type="button"
                className={`mr-chip${module === k ? " is-active" : ""}`}
                style={{ "--mr-c": m.color }}
                onClick={() => setModule(module === k ? null : k)}
              >
                <i className={`ti ${m.icon}`} aria-hidden="true" />
                {m.label}{" "}
                <span className="mr-chip-n">{moduleCounts[k] || 0}</span>
              </button>
            ))}
            {stage !== null && (
              <span className="mr-filter-pill">
                {STAGES[stage].label}
                <button
                  type="button"
                  onClick={() => setStage(null)}
                  aria-label="Show all statuses"
                >
                  <i className="ti ti-x" />
                </button>
              </span>
            )}
          </div>

          <div className="row g-3 align-items-center mb-3">
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search request, reason, approver..."
              />
            </div>
            <div className="col-auto">
              <div className="mr-period" role="group" aria-label="Period">
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={months === p ? "is-active" : ""}
                    onClick={() => setMonths(p)}
                    disabled={loading}
                    aria-pressed={months === p}
                  >
                    {p === 12 ? "1 year" : `${p} months`}
                  </button>
                ))}
              </div>
            </div>
            <div className="col d-none d-lg-block" />
            <div className="col-auto d-flex align-items-center gap-3">
              {generatedOn && (
                <span className="mr-updated" title="When this list was loaded">
                  <i className="ti ti-clock" aria-hidden="true" /> {generatedOn}
                </span>
              )}
              <ResetButton onClick={reset} disabled={loading} />
            </div>
          </div>

          <div className="company-policies-table">
            <SDLDataTable
              key={`${stage}|${module}|${searchQuery}|${months}`}
              data={filtered}
              columns={columns}
              onRowClick={(e) => setOpen(e.data)}
              loading={loading}
              emptyMessage={
                loading
                  ? " "
                  : rows.length
                    ? "No requests match."
                    : "You have no requests in this period."
              }
              className="company-policies-grid mr-grid"
              tableStyle={{ width: "100%", tableLayout: "fixed" }}
              removableSort
              paginator
              rows={10}
            />
          </div>
          <p className="mr-foot">
            <i className="ti ti-info-circle me-1" aria-hidden="true" />
            Requests made or falling in the period chosen; anything still open
            from the last year is always listed.
          </p>
        </div>
      </div>

      {open && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          role="dialog"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div
            className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg"
            role="document"
          >
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-bold text-truncate">
                  {open.moduleName} – {open.title}
                </h5>
                <button
                  type="button"
                  className="btn-close custom-btn-close p-0"
                  onClick={() => setOpen(null)}
                  aria-label="Close"
                >
                  <i className="ti ti-x" />
                </button>
              </div>
              <div className="modal-body">
                <div className="mr-det">
                  <div>
                    <div className="mr-det-lbl">Request</div>
                    <div className="mr-det-val">{open.detail}</div>
                    <div className="mr-sub">
                      Ref {open.id} · requested {open.reqOn}
                    </div>
                  </div>
                  <div>
                    <div className="mr-det-lbl">Status</div>
                    <StatusBadge r={open} />
                  </div>
                  <div>
                    <div className="mr-det-lbl">
                      {open.stage === "ACTION"
                        ? "To do"
                        : open.pendingWith
                          ? "Pending with"
                          : "Decided by"}
                    </div>
                    <WhereCell r={open} />
                  </div>
                </div>

                {open.purpose && (
                  <div className="mb-3">
                    <div className="mr-det-lbl">Purpose / Reason</div>
                    <div className="mr-det-text">{open.purpose}</div>
                  </div>
                )}
                {open.decision?.remarks && (
                  <div className="mb-3">
                    <div className="mr-det-lbl">Approver's remark</div>
                    <div className="mr-det-text">{open.decision.remarks}</div>
                  </div>
                )}
                {open.note && (
                  <div className="mr-note mb-3">
                    <i className="ti ti-info-circle me-1" aria-hidden="true" />
                    {open.note}
                  </div>
                )}

                <div className="mr-det-lbl mb-2">History</div>
                <ol className="mr-timeline">
                  {open.history.map((h, i) => (
                    <li key={i} className={h.open ? "is-open" : ""}>
                      <div className="mr-tl-what">
                        {h.what}
                        {h.who && <span className="mr-tl-who"> · {h.who}</span>}
                      </div>
                      <div className="mr-sub">
                        {h.on}
                        {h.open && ` · waiting ${plural(h.days || 0, "day")}`}
                      </div>
                      {h.remarks && (
                        <div className="mr-tl-rem">“{h.remarks}”</div>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => goTo(open)}
                >
                  <i className="ti ti-external-link me-1" aria-hidden="true" />
                  Open {open.moduleName}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .mr-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin: 0 0 12px; }
        .mr-tile {
          display: flex; align-items: center; gap: 10px; padding: 8px 12px; text-align: left; cursor: pointer;
          background: #fff; border: 1px solid #eceef1; border-left: 3px solid var(--mr-c); border-radius: 8px; transition: background .15s;
        }
        .mr-tile:hover { background: color-mix(in srgb, var(--mr-c) 5%, #fff); }
        .mr-tile.is-active { background: color-mix(in srgb, var(--mr-c) 10%, #fff); border-color: color-mix(in srgb, var(--mr-c) 40%, #fff); border-left-color: var(--mr-c); }
        .mr-tile.is-alert .mr-tile-num { color: var(--mr-c); }
        .mr-tile-ico {
          flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px;
          border-radius: 7px; background: color-mix(in srgb, var(--mr-c) 12%, #fff); color: var(--mr-c); font-size: 17px;
        }
        .mr-tile-body { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 6px; min-width: 0; }
        .mr-tile-num { font-size: 19px; font-weight: 700; line-height: 1.2; color: #111827; }
        .mr-tile-lbl { font-size: 13px; color: #4b5563; }
        .mr-tile-hint { flex-basis: 100%; font-size: 12px; color: #6b7280; }

        .mr-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px; margin: 4px 0 18px; }
        .mr-chip {
          display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px;
          border: 1px solid color-mix(in srgb, var(--mr-c) 35%, #fff); background: #fff; color: var(--mr-c); font-size: 13px; font-weight: 600;
        }
        .mr-chip:hover { background: color-mix(in srgb, var(--mr-c) 8%, #fff); }
        .mr-chip.is-active { background: var(--mr-c); border-color: var(--mr-c); color: #fff; }
        .mr-chip-n { padding: 0 7px; border-radius: 999px; background: color-mix(in srgb, var(--mr-c) 14%, #fff); font-size: 12px; }
        .mr-chip.is-active .mr-chip-n { background: rgba(255,255,255,.25); color: #fff; }
        .mr-filter-pill { display: inline-flex; align-items: center; gap: 4px; padding: 3px 6px 3px 12px; border-radius: 999px; background: #fff3e6; color: #b45309; font-size: 13px; font-weight: 600; }
        .mr-filter-pill button { border: 0; background: transparent; color: inherit; padding: 0 4px; }

        .mr-period { display: inline-flex; border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden; }
        .mr-period button { border: 0; background: #fff; padding: 6px 12px; font-size: 13px; color: #374151; }
        .mr-period button + button { border-left: 1px solid #d1d5db; }
        .mr-period button.is-active { background: #ea7a12; color: #fff; font-weight: 600; }
        .mr-updated { font-size: 12.5px; color: #6b7280; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }

        .mr-grid tbody tr { cursor: pointer; }
        .mr-req-title { font-weight: 600; color: #1f2937; margin-top: 4px; word-break: break-word; }
        .mr-sub { font-size: 12px; color: #6b7280; word-break: break-word; }
        .mr-mod {
          display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
          background: color-mix(in srgb, var(--mr-c) 12%, #fff); color: var(--mr-c);
        }
        .mr-purpose { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
        .mr-status {
          display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600;
          background: color-mix(in srgb, var(--mr-c) 12%, #fff); color: var(--mr-c); line-height: 1.3; white-space: normal; max-width: 100%;
        }
        .mr-where-name { font-weight: 600; color: #1f2937; word-break: break-word; }
        .mr-group-tag { display: inline-flex; align-items: center; margin-right: 6px; font-size: 11px; font-weight: 700; color: #7c3aed; text-transform: uppercase; letter-spacing: .03em; }
        .mr-since { font-size: 12px; color: #4b5563; }
        .mr-since.is-over { color: #c62828; font-weight: 600; }
        .mr-over-tag { margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: #fdecec; color: #c62828; font-size: 11px; font-weight: 700; }
        .mr-foot { margin: 12px 0 0; font-size: 12.5px; color: #6b7280; }

        .mr-det { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px; padding: 12px 14px; margin-bottom: 16px; border: 1px solid #eceef1; border-radius: 10px; background: #fbfcfd; }
        .mr-det-lbl { font-size: 11.5px; font-weight: 700; color: #6b7280; text-transform: uppercase; letter-spacing: .04em; margin-bottom: 3px; }
        .mr-det-val { font-weight: 600; color: #1f2937; }
        .mr-det-text { white-space: pre-wrap; word-break: break-word; color: #1f2937; }
        .mr-note { padding: 8px 12px; border-radius: 8px; background: #fff7ed; color: #9a3412; font-size: 13px; }
        .mr-timeline { list-style: none; margin: 0; padding: 0 0 0 18px; border-left: 2px solid #e5e7eb; }
        .mr-timeline li { position: relative; padding: 0 0 14px 6px; }
        .mr-timeline li::before {
          content: ""; position: absolute; left: -25px; top: 4px; width: 12px; height: 12px; border-radius: 50%;
          background: #fff; border: 2px solid #059669;
        }
        .mr-timeline li.is-open::before { border-color: #2563eb; background: #dbeafe; }
        .mr-tl-what { font-weight: 600; color: #1f2937; }
        .mr-tl-who { font-weight: 500; color: #374151; }
        .mr-tl-rem { margin-top: 2px; font-size: 13px; color: #374151; font-style: italic; word-break: break-word; }
      `}</style>
    </>
  );
};

export default MyRequests;
