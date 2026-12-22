import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import ResetButton from "../../../../shared/components/buttons/ResetButton";
import ExportExcelButton from "../../../../shared/components/buttons/ExportExcelButton";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import { confirmAction, notifyError, notifyInfo, notifySuccess, notifyWarning } from "../../../../shared/services/alertService";
import BulkLeaveRemarkModal from "../../modal/BulkLeaveRemarkModal";
import LeavesAuthorizationModal from "../../modal/LeavesAuthorizationModal";
import TicketBookingAuthorizationModal from "../../modal/TicketBookingAuthorizationModal";
import OutdoorDutyAuthorizationModal from "../../modal/OutdoorDutyAuthorizationModal";
import ConferenceRoomAuthorizationModal from "../../modal/ConferenceRoomAuthorizationModal";
import { conferenceModalConfig, conferenceRowFromTask } from "../../authorization/conferenceAuthConfig";
import { getAuthroizationTaskCount } from "../../store/ePortalAuthorizationCountSlice";
import { exportPendingAuthorizations, getAuthorizationTask, getPendingAuthorizations } from "../../services/mastersService";
import { bulkLeaveAuth } from "../../services/leavesService";
import { bulkGPAuth, bulkGPReviewRead } from "../../services/outdoorDutyService";
import { bulkTBAuth } from "../../services/ticketbookingService";
import "../../assets/css/wideContentPages.css";
import "../../assets/css/leaveAuthorization.css";

/*
 * Maintenance > Pending Authorizations (admin, read only).
 * Every open authorization task, whoever it is with:
 *   - summary tiles and one chip per task type (click to filter),
 *   - "By Person": who has how many, per task type, overdue, oldest,
 *   - a Person picker: one person's tasks, with a count per task type (click to list them),
 *   - "All Tasks": every task; a count or "View tasks" on a person opens it filtered.
 *   - Bulk approve / reject (Leave, Outdoor Duty, Ticket Booking) and bulk "Mark as Read"
 *     (Review OD Post Remarks): pick the task type, tick the tasks and decide them together,
 *     on behalf of whoever they are with.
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
 * Task types that can be approved / rejected in bulk, with the page's own bulk API.
 * Leave and Outdoor Duty send request IDs (TRAN_CODE), tickets send task IDs. The server
 * lets an admin decide requests pending with anyone (common/taskAuthAccess.php).
 */
const BULK_TYPES = {
  109: {
    noun: "leave request",
    max: 100,
    maxBytes: 200,
    remarkRequired: () => true,
    verbs: { A: "Approve", R: "Reject" },
    send: (action, remarks, rows) => bulkLeaveAuth({ action, remarks, ids: rows.map((t) => t.tranCode) }),
    rowOf: (rows, id) => rows.find((t) => String(t.tranCode) === String(id)),
    note: "Leave requests without enough balance, or applied late (except sick leave), are not approved in bulk; open them one by one.",
  },
  349: {
    noun: "outdoor duty request",
    max: 100,
    maxBytes: 500,
    remarkRequired: () => true,
    verbs: { A: "Approve", R: "Reject" },
    send: (action, remarks, rows) => bulkGPAuth({ action, remarks, ids: rows.map((t) => t.tranCode) }),
    rowOf: (rows, id) => rows.find((t) => String(t.tranCode) === String(id)),
  },
  346: {
    noun: "ticket request",
    max: 50,
    maxBytes: 200,
    remarkRequired: (action) => action === "R",
    verbs: { A: "Authorize", R: "Reject" },
    send: (action, remarks, rows) => bulkTBAuth({ action, remarks, task_ids: rows.map((t) => t.id) }),
    rowOf: (rows, id) => rows.find((t) => String(t.id) === String(id)),
  },
  // Review Outdoor Duty Post Remarks: no approve / reject, only "Mark as Read" (no remark).
  21: {
    readOnly: true,
    noun: "review",
    max: 100,
    verbs: { A: "Mark as Read" },
    send: (_action, _remarks, rows) => bulkGPReviewRead({ task_ids: rows.map((t) => t.id) }),
    rowOf: (rows, id) => rows.find((t) => String(t.id) === String(id)),
  },
};
const BULK_NAMES = "Leave, Outdoor Duty, OD Remarks Review or Ticket Booking";

const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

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
      OUT_TYPE_TEXT: d.OUT_TYPE_TEXT || "",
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
  const [personFilter, setPersonFilter] = useState(null); // ownerKey or null = everyone
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [openTask, setOpenTask] = useState(null); // { type, row } of the popup shown
  const [openingId, setOpeningId] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set()); // task ids ticked for bulk
  const [bulkAction, setBulkAction] = useState(null); // "A" | "R" while the remark popup is open
  const [bulkBusy, setBulkBusy] = useState(false);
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
    setPersonFilter(null);
    setSelectedIds(new Set());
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
      if (personFilter !== null && ownerKey(t) !== personFilter) return false;
      if (onlyOverdue && !t.overdue) return false;
      if (!q) return true;
      return [
        t.taskName,
        t.details,
        t.purpose,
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
  }, [tasks, taskFilter, personFilter, onlyOverdue, searchQuery]);

  const markSelectedRead = async () => {
    const n = selectedRows.length;
    const ok = await confirmAction(
      `Mark ${n} review${n === 1 ? "" : "s"} as read?`,
      "The post meeting remarks are marked as read and each employee is informed by email, so they can close their task.",
      { confirmButtonClass: "btn btn-success" }
    );
    if (ok) submitBulk("", "A");
  };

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

  /* ---------- person picker + that person's count per task type ---------- */
  const people = useMemo(() => {
    const map = new Map();
    tasks.forEach((t) => {
      const key = ownerKey(t);
      const cur = map.get(key) || {
        key,
        isGroup: !t.assignedTo,
        code: t.assignedTo,
        name: t.assignedTo ? t.assignedName : t.groupName,
        dept: t.assignedDept,
        people: t.groupPeople || [],
        tasks: [],
      };
      cur.tasks.push(t);
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [tasks]);

  const personOptions = useMemo(
    () =>
      people.map((p) => ({
        value: p.key,
        label: `${p.isGroup ? "Group: " : ""}${p.name}${p.code ? ` (${p.code})` : ""} · ${p.tasks.length}`,
      })),
    [people]
  );

  const person = personFilter ? people.find((p) => p.key === personFilter) || null : null;

  const personSummary = useMemo(() => {
    if (!person) return null;
    const map = new Map();
    person.tasks.forEach((t) => {
      const cur = map.get(t.taskId) || { id: t.taskId, name: t.taskName, count: 0, overdue: 0 };
      cur.count += 1;
      cur.overdue += t.overdue ? 1 : 0;
      map.set(t.taskId, cur);
    });
    return {
      types: [...map.values()].sort((a, b) => b.count - a.count),
      overdue: person.tasks.filter((t) => t.overdue).length,
      oldest: person.tasks.reduce((m, t) => Math.max(m, t.ageDays || 0), 0),
    };
  }, [person]);

  const taskRows = filtered;

  // Filters that change the list also drop the ticks, so nothing hidden stays selected.
  const changeTaskFilter = (id) => {
    setTaskFilter(id);
    setSelectedIds(new Set());
  };
  const changePerson = (key) => {
    setPersonFilter(key || null);
    setSelectedIds(new Set());
  };

  const openPersonTasks = (p, typeId = null) => {
    changePerson(p.key);
    if (typeId !== null) changeTaskFilter(typeId);
    setActiveTab("tasks");
  };

  /* ---------- bulk approve / reject ---------- */
  const bulkCfg = taskFilter !== null ? BULK_TYPES[taskFilter] || null : null;
  const selectedRows = bulkCfg ? taskRows.filter((t) => selectedIds.has(t.id)) : [];
  const allListedSelected = taskRows.length > 0 && selectedRows.length === taskRows.length;

  const toggleSelected = (t) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(t.id)) next.delete(t.id);
      else next.add(t.id);
      return next;
    });
  const toggleAllListed = () => setSelectedIds(allListedSelected ? new Set() : new Set(taskRows.map((t) => t.id)));

  const submitBulk = async (remarks, action = bulkAction) => {
    if (!bulkCfg || !selectedRows.length) return;
    const rows = selectedRows;
    setBulkBusy(true);
    let done = 0;
    const skipped = [];
    try {
      for (const part of chunk(rows, bulkCfg.max)) {
        const res = await bulkCfg.send(action, remarks, part);
        const data = res?.data || null;
        if (!res?.status && !Array.isArray(data?.skipped)) throw new Error(res?.message);
        done += (data?.done || []).length + (data?.closed || []).length;
        (data?.skipped || []).forEach((s) => {
          const row = bulkCfg.rowOf(rows, s.id);
          skipped.push(`${row?.raisedByName || s.name || "Request"} (Ref ${row?.tranCode || s.id}): ${s.reason}`);
        });
      }
      const verb = bulkCfg.readOnly
        ? "marked as read"
        : action === "A"
          ? bulkCfg.verbs.A === "Authorize"
            ? "authorized"
            : "approved"
          : "rejected";
      const message = `${done} ${bulkCfg.noun}${done === 1 ? "" : "s"} ${verb}.`;
      if (skipped.length) {
        notifyWarning(`${message}\nNot ${verb}:\n${skipped.join("\n")}`, "Some requests were skipped");
      } else {
        notifySuccess(message);
      }
      setBulkAction(null);
      setSelectedIds(new Set());
    } catch (err) {
      notifyError(err?.message || `Unable to update the ${bulkCfg.noun}s.`);
    } finally {
      setBulkBusy(false);
      load();
      dispatch(getAuthroizationTaskCount());
    }
  };

  const personColumns = [
    {
      header: "Assigned To",
      field: "name",
      sortable: true,
      // A fixed width: as a % it got 0px below desktop width, next to the fixed count columns.
      style: { width: "200px" },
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
          <button
            type="button"
            className="pa-count"
            style={{ "--pa-c": taskColor(tt.id) }}
            title={`Show these ${tt.name} tasks`}
            onClick={() => openPersonTasks(p, tt.id)}
          >
            {p.counts[tt.id]}
          </button>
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

  // The table redraws a row only when its data changes, so each row carries its tick.
  const taskData = bulkCfg ? taskRows.map((t) => ({ ...t, __selected: selectedIds.has(t.id) })) : taskRows;

  const selectColumn = {
    key: "select",
    headerClassName: "la-select-th",
    header: (
      <div className="la-select-cell" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={allListedSelected}
          onChange={toggleAllListed}
          disabled={!taskRows.length}
          title="Select all listed tasks"
          aria-label="Select all listed tasks"
        />
      </div>
    ),
    style: { width: "56px" },
    body: (t) => (
      <div className="la-select-cell" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={!!t.__selected} onChange={() => toggleSelected(t)} aria-label={`Select ${t.raisedByName || "task"}`} />
      </div>
    ),
  };

  const taskColumns = [
    ...(bulkCfg ? [selectColumn] : []),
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
      style: { width: "19%" },
      body: (t) => (
        <div>
          <div>{t.details || "-"}</div>
          {t.tranCode && <div className="pa-owner-sub">Ref {t.tranCode}</div>}
        </div>
      ),
    },
    {
      // Typed on the request: purpose of visit (outdoor duty), reason (leave, conference), remarks (ticket).
      header: "Purpose of Visit",
      field: "purpose",
      style: { width: "18%" },
      body: (t) =>
        t.purpose ? (
          <div className="pa-purpose" title={t.purpose}>
            {t.purpose}
          </div>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      header: "Raised By",
      field: "raisedByName",
      sortable: true,
      style: { width: "13%" },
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
      style: { width: "16%" },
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
        </div>
        <BreadcrumbNav
          items={[{ text: "Home", link: "/eportal/dashboard" }, { text: "Maintenance" }, { text: "Pending Authorizations" }]}
        />
      </div>

      {/* Summary: what is pending, overdue, with how many people, and the oldest. */}
      <div className="pa-kpis">
        <div className="pa-kpi" style={{ "--pa-k": "#ea7a12" }}>
          <span className="pa-kpi-ico"><i className="ti ti-list-check" aria-hidden="true" /></span>
          <div className="pa-kpi-body">
            <div className="pa-kpi-val">{loading ? "…" : stats.total}</div>
            <div className="pa-kpi-lbl">Pending tasks</div>
          </div>
        </div>
        <button
          type="button"
          className={`pa-kpi pa-kpi-btn${onlyOverdue ? " is-active" : ""}`}
          style={{ "--pa-k": "#dc2626" }}
          onClick={() => setOnlyOverdue((v) => !v)}
          title={onlyOverdue ? "Showing only overdue tasks: click to show all" : "Click to show only overdue tasks"}
          aria-pressed={onlyOverdue}
          data-sdl-tip
        >
          <span className="pa-kpi-ico"><i className="ti ti-alarm" aria-hidden="true" /></span>
          <span className="pa-kpi-body">
            <span className="pa-kpi-val">{loading ? "…" : stats.overdue}</span>
            <span className="pa-kpi-lbl">
              Overdue
              {!loading && stats.total > 0 && ` · ${Math.round((stats.overdue * 100) / stats.total)}%`}
            </span>
            {onlyOverdue && <span className="pa-kpi-hint">· showing only these</span>}
          </span>
        </button>
        <div className="pa-kpi" style={{ "--pa-k": "#2563eb" }}>
          <span className="pa-kpi-ico"><i className="ti ti-users" aria-hidden="true" /></span>
          <div className="pa-kpi-body">
            <div className="pa-kpi-val">{loading ? "…" : stats.people}</div>
            <div className="pa-kpi-lbl">People / groups</div>
          </div>
        </div>
        <div className="pa-kpi" style={{ "--pa-k": "#475569" }}>
          <span className="pa-kpi-ico"><i className="ti ti-hourglass" aria-hidden="true" /></span>
          <div className="pa-kpi-body">
            <div className="pa-kpi-val">
              {loading ? "…" : stats.oldest}
              <span className="pa-kpi-unit"> days</span>
            </div>
            <div className="pa-kpi-lbl">Oldest pending</div>
          </div>
        </div>
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          {/* Task type chips */}
          <div className="pa-chips">
            <button
              type="button"
              className={`pa-chip${taskFilter === null ? " is-active" : ""}`}
              style={{ "--pa-c": "#374151" }}
              onClick={() => changeTaskFilter(null)}
            >
              All <span className="pa-chip-n">{tasks.length}</span>
            </button>
            {taskTypes.map((tt) => (
              <button
                key={tt.id}
                type="button"
                className={`pa-chip${taskFilter === tt.id ? " is-active" : ""}`}
                style={{ "--pa-c": taskColor(tt.id) }}
                onClick={() => changeTaskFilter(taskFilter === tt.id ? null : tt.id)}
                title={tt.name}
              >
                {TASK_SHORT_NAMES[tt.id] || tt.name} <span className="pa-chip-n">{tt.count}</span>
              </button>
            ))}
            {generatedOn && (
              <span className="pa-updated" title="When this list was loaded">
                <i className="ti ti-clock" aria-hidden="true" /> Updated {generatedOn}
              </span>
            )}
          </div>

          <div className={`row g-3 align-items-center ${person && personSummary ? "mb-3" : "mb-4"}`}>
            <div className="col-lg-4 col-md-6 col-12">
              <SDLReactSelect
                value={personFilter || ""}
                options={personOptions}
                onChange={(v) => changePerson(v)}
                placeholder="Pending with: everyone (pick a person)"
                isLoading={loading}
              />
            </div>
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search name, code, task, details..." />
            </div>
            <div className="col d-none d-lg-block" />
            <div className="col-auto d-flex gap-3">
              <ResetButton onClick={reset} disabled={loading} />
              <ExportExcelButton onClick={doExport} busy={exporting} disabled={loading || !tasks.length} />
            </div>
          </div>

          {person && personSummary && (
            <div className="pa-person mb-4">
              <div className="pa-person-who">
                <i className={`ti ${person.isGroup ? "ti-users-group" : "ti-user"} pa-person-ico`} aria-hidden="true" />
                <span className="pa-owner-name">{person.name}</span>
                <span className="pa-owner-sub">
                  {person.isGroup ? "Group" : person.code}
                  {person.dept ? ` · ${person.dept}` : ""}
                </span>
              </div>
              <div className="pa-person-meta">
                <span>
                  <strong>{person.tasks.length}</strong> pending
                </span>
                <span className={personSummary.overdue ? "text-danger" : ""}>
                  <strong>{personSummary.overdue}</strong> overdue
                </span>
                <span>
                  oldest <strong>{personSummary.oldest}</strong>d
                </span>
              </div>
              <div className="pa-person-types">
                {personSummary.types.map((tt) => (
                  <button
                    key={tt.id}
                    type="button"
                    className={`pa-type-pill${taskFilter === tt.id ? " is-active" : ""}`}
                    style={{ "--pa-c": taskColor(tt.id) }}
                    onClick={() => {
                      changeTaskFilter(taskFilter === tt.id ? null : tt.id);
                      setActiveTab("tasks");
                    }}
                    title={`List ${person.name}'s ${tt.name} tasks${tt.overdue ? ` (${tt.overdue} overdue)` : ""}`}
                  >
                    {TASK_SHORT_NAMES[tt.id] || tt.name}
                    <span className="pa-type-n">{tt.count}</span>
                    {tt.overdue > 0 && <span className="pa-type-dot" aria-label={`${tt.overdue} overdue`} />}
                  </button>
                ))}
              </div>
              <button type="button" className="pa-person-clear" onClick={() => changePerson(null)} title="Show everyone">
                <i className="ti ti-x" /> Everyone
              </button>
            </div>
          )}

          <SDLTabsComponent tabs={TABS} selectedTab={activeTab} onTabChange={setActiveTab}>
            <div className="company-policies-table pt-2">
              {activeTab === "person" ? (
                <SDLDataTable
                  key={`p|${activeTab}|${taskFilter}|${personFilter}|${onlyOverdue}|${searchQuery}`}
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
                  key={`t|${activeTab}|${taskFilter}|${personFilter}|${onlyOverdue}|${searchQuery}`}
                  data={taskData}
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

          {activeTab === "tasks" && (
            <div className="la-bulk-bar">
              {bulkCfg ? (
                <>
                  <div>
                    <div className="la-bulk-count">
                      {selectedRows.length} of {taskRows.length} selected
                    </div>
                    <small>
                      {bulkCfg.readOnly
                        ? "Marks the post meeting remarks as read on behalf of whoever each review is with; saved under your name."
                        : "You decide on behalf of whoever each request is pending with; the decision is saved under your name."}
                      {bulkCfg.note ? ` ${bulkCfg.note}` : ""}
                    </small>
                  </div>
                  {bulkCfg.readOnly ? (
                    <button
                      type="button"
                      className="btn btn-success"
                      onClick={markSelectedRead}
                      disabled={bulkBusy || !selectedRows.length}
                    >
                      <i className="ti ti-checks me-1" />
                      {bulkBusy ? "Processing..." : "Mark as Read"}
                    </button>
                  ) : (
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => setBulkAction("R")}
                      disabled={bulkBusy || !selectedRows.length}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="btn btn-success"
                      onClick={() => setBulkAction("A")}
                      disabled={bulkBusy || !selectedRows.length}
                    >
                      {bulkBusy ? "Processing..." : bulkCfg.verbs.A}
                    </button>
                  </div>
                  )}
                </>
              ) : (
                <small>
                  <i className="ti ti-info-circle me-1" aria-hidden="true" />
                  To approve or reject in bulk, pick the task type {BULK_NAMES} above (and a person if you like), then tick
                  the tasks.
                </small>
              )}
            </div>
          )}
        </div>
      </div>

      {bulkAction && bulkCfg && !bulkCfg.readOnly && (
        <BulkLeaveRemarkModal
          action={bulkAction}
          count={selectedRows.length}
          noun={bulkCfg.noun}
          verbs={bulkCfg.verbs}
          maxBytes={bulkCfg.maxBytes}
          remarkRequired={bulkCfg.remarkRequired(bulkAction)}
          info={`You are deciding on behalf of whoever each request is pending with. The remark is saved on each ${
            bulkAction === "A" ? "approved" : "rejected"
          } request and the employees are informed as usual.`}
          busy={bulkBusy}
          onSubmit={submitBulk}
          onClose={() => setBulkAction(null)}
        />
      )}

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
        .pa-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 0 0 12px; }
        .pa-kpi {
          display: flex; align-items: center; gap: 10px; padding: 7px 12px; text-align: left;
          background: #fff; border: 1px solid #eceef1; border-left: 3px solid var(--pa-k); border-radius: 8px;
        }
        .pa-kpi-body { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 6px; min-width: 0; }
        .pa-kpi-ico {
          flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px;
          border-radius: 7px; background: color-mix(in srgb, var(--pa-k) 12%, #fff); color: var(--pa-k); font-size: 16px;
        }
        .pa-kpi-val { font-size: 18px; font-weight: 700; line-height: 1.2; color: #111827; }
        .pa-kpi-unit { font-size: 13px; font-weight: 600; color: #6b7280; }
        .pa-kpi-lbl { font-size: 13px; color: #4b5563; }
        .pa-kpi-hint { font-size: 12px; color: #b91c1c; }
        .pa-kpi-btn { cursor: pointer; transition: background .15s; }
        .pa-kpi-btn .pa-kpi-val { color: #b91c1c; }
        .pa-kpi-btn:hover { background: #fff7f7; }
        .pa-kpi-btn.is-active { background: #fef2f2; border-color: #fecaca; border-left-color: #dc2626; }
        .pa-updated { margin-left: auto; align-self: center; font-size: 12.5px; color: #6b7280; display: inline-flex; align-items: center; gap: 4px; }
        .pa-chips { display: flex; flex-wrap: wrap; gap: 10px 12px; margin: 4px 0 20px; }
        .pa-chip {
          display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px;
          border: 1px solid color-mix(in srgb, var(--pa-c) 35%, #fff); background: #fff;
          color: var(--pa-c); font-size: 13px; font-weight: 600;
        }
        .pa-chip:hover { background: color-mix(in srgb, var(--pa-c) 8%, #fff); }
        .pa-chip.is-active { background: var(--pa-c); border-color: var(--pa-c); color: #fff; }
        .pa-chip-n { padding: 0 7px; border-radius: 999px; background: color-mix(in srgb, var(--pa-c) 14%, #fff); font-size: 12px; }
        .pa-chip.is-active .pa-chip-n { background: rgba(255,255,255,.25); color: #fff; }

        .pa-person {
          display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; padding: 6px 12px;
          border: 1px solid #eceef1; border-radius: 10px; background: #fbfcfd;
        }
        .pa-person-who { display: flex; align-items: baseline; gap: 8px; }
        .pa-person-ico { color: #6b7280; align-self: center; }
        .pa-person-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; font-size: 13px; color: #4b5563; }
        .pa-person-types { display: flex; flex-wrap: wrap; gap: 6px; flex: 1 1 auto; }
        .pa-type-pill {
          position: relative; display: inline-flex; align-items: center; gap: 6px; padding: 2px 4px 2px 10px; border-radius: 999px;
          border: 1px solid color-mix(in srgb, var(--pa-c) 35%, #fff); background: #fff; color: var(--pa-c); font-size: 12.5px; font-weight: 600;
        }
        .pa-type-pill:hover { background: color-mix(in srgb, var(--pa-c) 8%, #fff); }
        .pa-type-pill.is-active { background: var(--pa-c); border-color: var(--pa-c); color: #fff; }
        .pa-type-n { min-width: 22px; padding: 0 6px; border-radius: 999px; text-align: center; background: color-mix(in srgb, var(--pa-c) 14%, #fff); color: var(--pa-c); }
        .pa-type-pill.is-active .pa-type-n { background: rgba(255,255,255,.25); color: #fff; }
        .pa-type-dot { position: absolute; top: -3px; right: -3px; width: 9px; height: 9px; border-radius: 50%; background: #dc2626; border: 2px solid #fff; }
        .pa-person-clear { margin-left: auto; border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 2px 10px; font-size: 12px; color: #374151; }
        button.pa-count { border: 0; cursor: pointer; }
        button.pa-count:hover { background: var(--pa-c); color: #fff; }
        .pa-filter-pill {
          display: inline-flex; align-items: center; gap: 6px; padding: 4px 6px 4px 12px; border-radius: 999px;
          background: #fff3e6; color: #b45309; font-size: 13px; font-weight: 600;
        }
        .pa-filter-pill button { border: 0; background: transparent; color: inherit; padding: 0 4px; }

        .pa-owner-name { font-weight: 600; color: #1f2937; }
        .pa-owner-sub { font-size: 12px; color: #6b7280; }
        .pa-purpose { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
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
