import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import ResetButton from "../../../../shared/components/buttons/ResetButton";
import ExportExcelButton from "../../../../shared/components/buttons/ExportExcelButton";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import { notifyError, notifyInfo } from "../../../../shared/services/alertService";
import LeavesAuthorizationModal from "../../modal/LeavesAuthorizationModal";
import TicketBookingAuthorizationModal from "../../modal/TicketBookingAuthorizationModal";
import OutdoorDutyAuthorizationModal from "../../modal/OutdoorDutyAuthorizationModal";
import ConferenceRoomAuthorizationModal from "../../modal/ConferenceRoomAuthorizationModal";
import { conferenceModalConfig, conferenceRowFromTask } from "../../authorization/conferenceAuthConfig";
import { getAuthroizationTaskCount } from "../../store/ePortalAuthorizationCountSlice";
import { exportPendingAuthorizations, getAuthorizationTask, getPendingAuthorizations } from "../../services/mastersService";
import "../../assets/css/wideContentPages.css";

/*
 * Maintenance > Pending Authorizations (admin, read only).
 * Every open authorization task, whoever it is with:
 *   - summary tiles and one chip per task type (click to filter),
 *   - "By Person": who has how many, per task type, overdue, oldest,
 *   - "All Tasks": every task; "View tasks" on a person opens it filtered to that person.
 *   - Clicking a task opens the same popup as the task's own authorization page, so the
 *     admin can authorize or reject it on behalf of whoever it is pending with (the
 *     server allows this for users with this menu; the decision is saved under the admin).
 * Tasks with no single assignee belong to profile groups (e.g. Conference Room Booking).
 */

const TABS = [
  { key: "person", label: "By Person" },
  { key: "tasks", label: "All Tasks" },
];

// One colour per task type (by task id), used for the chips and the task tags.
// Short column headers for the By Person grid (full name shows on hover),
// so all the task-type columns fit without a horizontal scroll.
const TASK_SHORT_NAMES = {
  109: "Leave",
  349: "Outdoor Duty",
  357: "Conference Room",
  21: "OD Remarks Review",
  22: "OD Post Remarks",
  346: "Ticket Booking",
};

const TASK_COLORS = {
  109: "#2563eb", // Leave
  349: "#d97706", // Outdoor Duty Request
  22: "#0891b2", // OD Post Remarks
  21: "#7c3aed", // Review OD Post Remarks
  346: "#db2777", // Ticket Booking
  357: "#059669", // Conference Room
};
const taskColor = (id) => TASK_COLORS[id] || "#475569";

/*
 * A task from getTable.php -> the row its popup expects, exactly as the task pages build it
 * (useLeavesAuthorizationHandler, useTicketBookingAuthorizationHandler,
 * useOutdoorDutyAuthorizationHandler). Conference uses conferenceRowFromTask().
 */
const popupRow = (type, item) => {
  const d = Array.isArray(item.DETAILS) ? {} : item.DETAILS || {};
  if (type === 109) {
    return {
      ...item,
      LVE_DATE_FR: d.LVE_DATE_FR || "",
      LVE_DATE_TO: d.LVE_DATE_TO || "",
      LVE_START_ON: d.LVE_START_ON || "",
      LVE_END_ON: d.LVE_END_ON || "",
      REMARKS: d.REMARKS || "",
      LVE_CODE: d.LVE_CODE || "",
      TOTAL_DAYS: d.TOTAL_DAYS || "",
      REASON: d.REASON || "",
      status: d.status || "",
      STATUS: d.STATUS || "",
      statusColor: d.statusColor || "",
    };
  }
  if (type === 346) {
    return {
      ...item,
      SITE_CODE: item.SITE_CODE || d.SITE_CODE || "",
      REQ_DATE: d.REQ_DATE || "",
      REMARKS: d.REMARKS || "",
      TRVL_CLASS: d.TRVL_CLASS || "",
      PERSON_NAME: d.PERSON_NAME || "",
      TRVL_MODE: d.TRVL_MODE || "",
      TRVL_DATE: d.TRVL_DATE || "",
      TRVL_FROM_LOC: d.TRVL_FROM_LOC || "",
      TRVL_TO_LOC: d.TRVL_TO_LOC || "",
      TRVL_FT_NAME: d.TRVL_FT_NAME || "",
      TRVL_FT_NO: d.TRVL_FT_NO || "",
      TTNT_DEPR_TIME: d.TTNT_DEPR_TIME || "",
      TTNT_ARVL_TIME: d.TTNT_ARVL_TIME || "",
      DETAIL_STATUS: d.STATUS || "",
    };
  }
  if (type === 349 || type === 21) {
    return {
      ...item,
      OUT_TYPE: d.OUT_TYPE || "",
      REMARKS: d.REMARKS || "",
      POST_REMARKS: d.POST_REMARKS || "",
      POST_REMARKS_DOC: d.POST_REMARKS_DOC || "",
      GPASS_DATE: d.GPASS_DATE || "",
      DETAIL_STATUS: d.STATUS || "",
    };
  }
  return item;
};

const ownerKey = (t) => (t.assignedTo ? t.assignedTo : `G:${t.groupName}`);

/* ---------- cells ---------- */
const OwnerCell = ({ isGroup, code, name, dept, people }) =>
  isGroup ? (
    <div className="pa-owner">
      <span className="pa-group-tag">
        <i className="ti ti-users-group me-1" aria-hidden="true" />
        Group
      </span>
      <div className="pa-owner-name">{name}</div>
      {people?.length > 0 && <div className="pa-owner-sub">{people.join(", ")}</div>}
    </div>
  ) : (
    <div className="pa-owner">
      <div className="pa-owner-name">{name || "-"}</div>
      <div className="pa-owner-sub">
        {code}
        {dept ? ` · ${dept}` : ""}
      </div>
    </div>
  );

const AgeCell = ({ days, overdue }) => (
  <span className={`pa-age ${overdue ? "is-over" : ""}`}>
    {days} day{days === 1 ? "" : "s"}
    {overdue && <span className="pa-over-tag">Overdue</span>}
  </span>
);

const PendingAuthorizations = () => {
  const [tasks, setTasks] = useState([]);
  const [generatedOn, setGeneratedOn] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [activeTab, setActiveTab] = useState("person");
  const [taskFilter, setTaskFilter] = useState(null); // task id or null = all
  const [ownerFilter, setOwnerFilter] = useState(null); // { key, label } or null
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [openTask, setOpenTask] = useState(null); // { type, row } of the popup shown
  const [openingId, setOpeningId] = useState(null);
  const dispatch = useDispatch();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPendingAuthorizations();
      if (res?.status) {
        setTasks(Array.isArray(res.data?.tasks) ? res.data.tasks : []);
        setGeneratedOn(res.data?.generatedOn || "");
      } else {
        setTasks([]);
        notifyError(res?.message || "Unable to load the pending authorizations.");
      }
    } catch (err) {
      setTasks([]);
      notifyError(err?.message || "Unable to load the pending authorizations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect
  }, [load]);

  const reset = () => {
    setTaskFilter(null);
    setOwnerFilter(null);
    setOnlyOverdue(false);
    setSearchQuery("");
    load();
  };

  const doExport = async () => {
    setExporting(true);
    try {
      await exportPendingAuthorizations();
    } catch (err) {
      notifyError(err?.message || "Unable to export.");
    } finally {
      setExporting(false);
    }
  };

  /* ---------- open a task in its authorization popup ---------- */
  const openTaskPopup = async (t) => {
    if (t.taskId === 22) {
      notifyInfo(
        "This is the employee's own task: they write their Post Meeting Remarks on the Outdoor Duty page. It cannot be done on their behalf.",
        "Employee task"
      );
      return;
    }
    if (![109, 346, 349, 21, 357].includes(t.taskId)) {
      notifyInfo("This task type has no authorization popup yet.", "Not available");
      return;
    }
    setOpeningId(t.id);
    try {
      const res = await getAuthorizationTask(t.taskId, t.id);
      const row = Array.isArray(res?.tasks) ? res.tasks[0] : null;
      if (!res?.status || !row) {
        notifyError(res?.message || "This task is no longer pending.");
        load();
        return;
      }
      setOpenTask({ type: t.taskId, row: t.taskId === 357 ? row : popupRow(t.taskId, row) });
    } catch (err) {
      notifyError(err?.message || "Unable to open the task.");
    } finally {
      setOpeningId(null);
    }
  };

  const closeTaskPopup = () => setOpenTask(null);

  // After authorize / reject: refresh this list and the header's task counts.
  const afterDecision = () => {
    setOpenTask(null);
    load();
    dispatch(getAuthroizationTaskCount());
  };

  /* ---------- summary ---------- */
  const taskTypes = useMemo(() => {
    const map = new Map();
    tasks.forEach((t) => {
      const cur = map.get(t.taskId) || { id: t.taskId, name: t.taskName, count: 0 };
      cur.count += 1;
      map.set(t.taskId, cur);
    });
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [tasks]);

  const stats = useMemo(
    () => ({
      total: tasks.length,
      overdue: tasks.filter((t) => t.overdue).length,
      people: new Set(tasks.map(ownerKey)).size,
      oldest: tasks.reduce((m, t) => Math.max(m, t.ageDays || 0), 0),
    }),
    [tasks]
  );

  /* ---------- filtering (task type, overdue, search) ---------- */
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (taskFilter !== null && t.taskId !== taskFilter) return false;
      if (onlyOverdue && !t.overdue) return false;
      if (!q) return true;
      return [
        t.taskName,
        t.details,
        t.raisedBy,
        t.raisedByName,
        t.assignedTo,
        t.assignedName,
        t.assignedDept,
        t.groupName,
        ...(t.groupPeople || []),
        t.tranCode,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [tasks, taskFilter, onlyOverdue, searchQuery]);

  /* ---------- by person ---------- */
  const visibleTypes = useMemo(
    () => (taskFilter === null ? taskTypes : taskTypes.filter((t) => t.id === taskFilter)),
    [taskTypes, taskFilter]
  );

  const byPerson = useMemo(() => {
    const map = new Map();
    filtered.forEach((t) => {
      const key = ownerKey(t);
      const cur = map.get(key) || {
        key,
        isGroup: !t.assignedTo,
        code: t.assignedTo,
        name: t.assignedTo ? t.assignedName : t.groupName,
        dept: t.assignedDept,
        people: t.groupPeople || [],
        counts: {},
        total: 0,
        overdue: 0,
        oldest: 0,
      };
      cur.counts[t.taskId] = (cur.counts[t.taskId] || 0) + 1;
      cur.total += 1;
      cur.overdue += t.overdue ? 1 : 0;
      cur.oldest = Math.max(cur.oldest, t.ageDays || 0);
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) => b.total - a.total || String(a.name).localeCompare(String(b.name)));
  }, [filtered]);

  const taskRows = useMemo(
    () => (ownerFilter ? filtered.filter((t) => ownerKey(t) === ownerFilter.key) : filtered),
    [filtered, ownerFilter]
  );

  const openPersonTasks = (p) => {
    setOwnerFilter({ key: p.key, label: p.isGroup ? `Group: ${p.name}` : `${p.code} - ${p.name}` });
    setActiveTab("tasks");
  };

  const personColumns = [
    {
      header: "Assigned To",
      field: "name",
      sortable: true,
      style: { width: "20%" },
      body: (p) => <OwnerCell {...p} />,
    },
    ...visibleTypes.map((tt) => ({
      header: <span title={tt.name}>{TASK_SHORT_NAMES[tt.id] || tt.name}</span>,
      field: `c${tt.id}`,
      align: "center",
      headerClassName: "pa-head-wrap",
      style: { width: "100px" },
      body: (p) =>
        p.counts[tt.id] ? (
          <span className="pa-count" style={{ "--pa-c": taskColor(tt.id) }}>
            {p.counts[tt.id]}
          </span>
        ) : (
          <span className="text-muted">–</span>
        ),
    })),
    {
      header: "Total",
      field: "total",
      sortable: true,
      align: "center",
      style: { width: "80px" },
      body: (p) => <strong>{p.total}</strong>,
    },
    {
      header: "Overdue",
      field: "overdue",
      sortable: true,
      align: "center",
      style: { width: "90px" },
      body: (p) => (p.overdue ? <span className="pa-over-num">{p.overdue}</span> : <span className="text-muted">0</span>),
    },
    {
      header: "Oldest",
      field: "oldest",
      sortable: true,
      align: "center",
      style: { width: "90px", whiteSpace: "nowrap" },
      body: (p) => `${p.oldest} day${p.oldest === 1 ? "" : "s"}`,
    },
    {
      header: "Action",
      align: "center",
      style: { width: "70px" },
      body: (p) => (
        <button
          type="button"
          className="btn btn-sm btn-outline-primary sdl-icon-btn"
          title="View tasks"
          aria-label="View tasks"
          onClick={() => openPersonTasks(p)}
        >
          <i className="ti ti-eye" />
        </button>
      ),
    },
  ];

  const taskColumns = [
    {
      header: "Task",
      field: "taskName",
      sortable: true,
      style: { width: "17%" },
      body: (t) => (
        <span className="pa-task-tag" style={{ "--pa-c": taskColor(t.taskId) }}>
          {t.taskName}
        </span>
      ),
    },
    {
      header: "Details",
      field: "details",
      style: { width: "25%" },
      body: (t) => (
        <div>
          <div>{t.details || "-"}</div>
          {t.tranCode && <div className="pa-owner-sub">Ref {t.tranCode}</div>}
        </div>
      ),
    },
    {
      header: "Raised By",
      field: "raisedByName",
      sortable: true,
      style: { width: "15%" },
      body: (t) => (
        <div className="pa-owner">
          <div className="pa-owner-name">{t.raisedByName || "-"}</div>
          <div className="pa-owner-sub">{t.raisedBy}</div>
        </div>
      ),
    },
    {
      header: "Pending With",
      field: "assignedName",
      sortable: true,
      style: { width: "22%" },
      body: (t) => (
        <OwnerCell
          isGroup={!t.assignedTo}
          code={t.assignedTo}
          name={t.assignedTo ? t.assignedName : t.groupName}
          dept={t.assignedDept}
          people={t.groupPeople}
        />
      ),
    },
    { header: "Created On", field: "createdYmd", sortable: true, style: { width: "110px" }, body: (t) => t.createdOn || "-" },
    {
      header: "Pending For",
      field: "ageDays",
      sortable: true,
      style: { width: "130px" },
      body: (t) => <AgeCell days={t.ageDays} overdue={t.overdue} />,
    },
    {
      header: "Action",
      style: { width: "80px" },
      body: (t) => (
        <button
          type="button"
          className="btn btn-sm btn-outline-primary sdl-icon-btn"
          title={t.taskId === 22 ? "Employee's own task" : "Open to authorize / reject"}
          aria-label="Open task"
          disabled={openingId !== null}
          onClick={(e) => {
            e.stopPropagation();
            openTaskPopup(t);
          }}
        >
          {openingId === t.id ? (
            <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
          ) : (
            <i className="ti ti-external-link" />
          )}
        </button>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>Pending Authorizations</h4>
          <h6 className="text-muted fw-normal">
            Every open authorization task, whoever it is with{generatedOn ? ` · as of ${generatedOn}` : ""}
          </h6>
        </div>
        <BreadcrumbNav
          items={[{ text: "Home", link: "/eportal/dashboard" }, { text: "Maintenance" }, { text: "Pending Authorizations" }]}
        />
      </div>

      {/* Summary tiles */}
      <div className="row g-3 mb-3">
        {[
          { label: "Pending tasks", value: stats.total, icon: "ti-list-check", tone: "orange" },
          { label: "Overdue", value: stats.overdue, icon: "ti-alarm", tone: "red", onClick: () => setOnlyOverdue((v) => !v), active: onlyOverdue },
          { label: "People / groups with tasks", value: stats.people, icon: "ti-users", tone: "blue" },
          { label: "Oldest pending", value: `${stats.oldest} days`, icon: "ti-hourglass", tone: "slate" },
        ].map((k) => (
          <div className="col-xl-3 col-sm-6" key={k.label}>
            <button
              type="button"
              className={`pa-kpi pa-kpi-${k.tone}${k.onClick ? " is-clickable" : ""}${k.active ? " is-active" : ""}`}
              onClick={k.onClick}
              disabled={!k.onClick}
              title={k.onClick ? "Show only overdue tasks" : undefined}
            >
              <span className="pa-kpi-icon">
                <i className={`ti ${k.icon}`} aria-hidden="true" />
              </span>
              <span>
                <span className="pa-kpi-value">{loading ? "…" : k.value}</span>
                <span className="pa-kpi-label">
                  {k.label}
                  {k.active ? " (filter on)" : ""}
                </span>
              </span>
            </button>
          </div>
        ))}
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          {/* Task type chips */}
          <div className="pa-chips mb-3">
            <button
              type="button"
              className={`pa-chip${taskFilter === null ? " is-active" : ""}`}
              style={{ "--pa-c": "#374151" }}
              onClick={() => setTaskFilter(null)}
            >
              All <span className="pa-chip-n">{tasks.length}</span>
            </button>
            {taskTypes.map((tt) => (
              <button
                key={tt.id}
                type="button"
                className={`pa-chip${taskFilter === tt.id ? " is-active" : ""}`}
                style={{ "--pa-c": taskColor(tt.id) }}
                onClick={() => setTaskFilter(taskFilter === tt.id ? null : tt.id)}
              >
                {tt.name} <span className="pa-chip-n">{tt.count}</span>
              </button>
            ))}
          </div>

          <div className="row g-2 mb-3 align-items-center">
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search name, code, task, details..." />
            </div>
            <div className="col">
              {ownerFilter && activeTab === "tasks" && (
                <span className="pa-filter-pill">
                  Pending with: {ownerFilter.label}
                  <button type="button" aria-label="Show everyone" onClick={() => setOwnerFilter(null)}>
                    <i className="ti ti-x" />
                  </button>
                </span>
              )}
            </div>
            <div className="col-auto d-flex gap-2">
              <ResetButton onClick={reset} disabled={loading} />
              <ExportExcelButton onClick={doExport} busy={exporting} disabled={loading || !tasks.length} />
            </div>
          </div>

          <SDLTabsComponent tabs={TABS} selectedTab={activeTab} onTabChange={setActiveTab}>
            <div className="company-policies-table pt-2">
              {activeTab === "person" ? (
                <SDLDataTable
                  data={byPerson}
                  columns={personColumns}
                  loading={loading}
                  emptyMessage={loading ? " " : "No pending authorizations."}
                  className="company-policies-grid"
                  tableStyle={{ width: "100%", tableLayout: "fixed" }}
                  removableSort
                  paginator
                  rows={10}
                />
              ) : (
                <SDLDataTable
                  data={taskRows}
                  columns={taskColumns}
                  onRowClick={(e) => openingId === null && openTaskPopup(e.data)}
                  loading={loading}
                  emptyMessage={loading ? " " : "No pending authorizations."}
                  className="company-policies-grid"
                  tableStyle={{ width: "100%" }}
                  removableSort
                  paginator
                  rows={10}
                />
              )}
            </div>
          </SDLTabsComponent>
        </div>
      </div>

      {/* The same popups as the task pages; the admin decides on behalf of the assignee. */}
      {openTask?.type === 109 && (
        <LeavesAuthorizationModal leaves={openTask.row} isOpen onClose={closeTaskPopup} onSuccess={afterDecision} />
      )}
      {openTask?.type === 346 && (
        <TicketBookingAuthorizationModal ticketbooking={openTask.row} isOpen onClose={closeTaskPopup} onSuccess={afterDecision} />
      )}
      {(openTask?.type === 349 || openTask?.type === 21) && (
        <OutdoorDutyAuthorizationModal outddorduty={openTask.row} isOpen onClose={closeTaskPopup} onSuccess={afterDecision} />
      )}
      {openTask?.type === 357 && (
        <ConferenceRoomAuthorizationModal
          formSettings={{ ...conferenceModalConfig(conferenceRowFromTask(openTask.row)), isOpen: true }}
          onSuccess={afterDecision}
          onClose={closeTaskPopup}
        />
      )}

      <style>{`
        .pa-kpi {
          width: 100%; display: flex; align-items: center; gap: 12px; text-align: left;
          padding: 14px 16px; border-radius: 12px; border: 1px solid #eceef1; background: #fff;
          box-shadow: 0 1px 2px rgba(16,24,40,.04);
        }
        .pa-kpi:disabled { opacity: 1; cursor: default; }
        .pa-kpi.is-clickable:hover { border-color: #fca5a5; }
        .pa-kpi.is-active { border-color: #dc2626; box-shadow: 0 0 0 2px rgba(220,38,38,.15); }
        .pa-kpi-icon { width: 42px; height: 42px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; font-size: 21px; flex: 0 0 auto; }
        .pa-kpi-orange .pa-kpi-icon { background: #fff3e6; color: #ea7a12; }
        .pa-kpi-red .pa-kpi-icon { background: #fdecec; color: #dc2626; }
        .pa-kpi-blue .pa-kpi-icon { background: #e8f0fe; color: #2563eb; }
        .pa-kpi-slate .pa-kpi-icon { background: #eef1f5; color: #475569; }
        .pa-kpi-value { display: block; font-size: 22px; font-weight: 700; color: #111827; line-height: 1.1; }
        .pa-kpi-label { display: block; font-size: 12.5px; color: #6b7280; }

        .pa-chips { display: flex; flex-wrap: wrap; gap: 8px; }
        .pa-chip {
          display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px;
          border: 1px solid color-mix(in srgb, var(--pa-c) 35%, #fff); background: #fff;
          color: var(--pa-c); font-size: 13px; font-weight: 600;
        }
        .pa-chip:hover { background: color-mix(in srgb, var(--pa-c) 8%, #fff); }
        .pa-chip.is-active { background: var(--pa-c); border-color: var(--pa-c); color: #fff; }
        .pa-chip-n { padding: 0 7px; border-radius: 999px; background: color-mix(in srgb, var(--pa-c) 14%, #fff); font-size: 12px; }
        .pa-chip.is-active .pa-chip-n { background: rgba(255,255,255,.25); color: #fff; }

        .pa-filter-pill {
          display: inline-flex; align-items: center; gap: 6px; padding: 4px 6px 4px 12px; border-radius: 999px;
          background: #fff3e6; color: #b45309; font-size: 13px; font-weight: 600;
        }
        .pa-filter-pill button { border: 0; background: transparent; color: inherit; padding: 0 4px; }

        .pa-owner-name { font-weight: 600; color: #1f2937; }
        .pa-owner-sub { font-size: 12px; color: #6b7280; }
        .pa-group-tag { display: inline-flex; align-items: center; font-size: 11px; font-weight: 700; color: #7c3aed; text-transform: uppercase; letter-spacing: .03em; }
        .pa-count {
          display: inline-block; min-width: 28px; padding: 2px 8px; border-radius: 999px; text-align: center;
          background: color-mix(in srgb, var(--pa-c) 12%, #fff); color: var(--pa-c); font-weight: 700;
        }
        .pa-over-num { display: inline-block; min-width: 28px; padding: 2px 8px; border-radius: 999px; background: #fdecec; color: #c62828; font-weight: 700; }
        .pa-task-tag {
          display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600;
          background: color-mix(in srgb, var(--pa-c) 12%, #fff); color: var(--pa-c);
        }
        .pa-age { white-space: nowrap; }
        .pa-head-wrap, .pa-head-wrap .p-column-title { white-space: normal; line-height: 1.25; }
        .pa-age.is-over { color: #c62828; font-weight: 600; }
        .pa-over-tag { margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: #fdecec; color: #c62828; font-size: 11px; font-weight: 700; }
      `}</style>
    </>
  );
};

export default PendingAuthorizations;
