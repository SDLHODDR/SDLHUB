import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { ActivityPageLayout, ActivitySectionHead } from "./common/ActivityLayout";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLActionButtons from "../../../../shared/components/buttons/SDLActionButtons";
import Badge from "../../../../shared/components/Badge";
import EportalPageLoader from "../loader/EportalPageLoader";
import TimesheetTaskModal from "../../modal/TimesheetTaskModal";
import TimesheetTaskDetailsModal from "../../modal/TimesheetTaskDetailsModal";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import { handleError, apiError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { toDMYDate, toISODate, isoToDate } from "../../../../shared/utils/formatUtils";
import {
  getTimesheetDay,
  getTimesheetMonth,
  getTimesheetManagers,
  deleteTimesheetTask,
  submitTimesheet,
  openTimesheetDocument,
} from "../../services/timesheetService";
import { TS_DAY_MARK, TS_DAY_STATUS_BADGE, TS_TASK_COMPLETED, taskStatusBadge } from "../../constants/timesheetConstants";
import "../../assets/css/wideContentPages.css";
import "../../assets/css/timesheet.css";

/*
 * My Activities > Daily Timesheet.
 * Pick a day on the calendar, add the tasks worked on (category, task,
 * status, optional document), then submit the day. A submitted day is read-only.
 * Past days are view-only: click a task to see its details. Calendar days are coloured
 * by their tasks' status (all / some / none completed).
 * In Progress / On Hold tasks are carried forward to the next working day (done by
 * the server when today's timesheet is opened) until they are marked Completed.
 */

const TS_LEGEND = Object.values(TS_DAY_MARK).map((mark) => ({ label: mark.legend, className: mark.className }));
const Timesheet = () => {
  const location = useLocation();
  const portalHome = `/${getPortalFromPath(location.pathname).key}/dashboard`;

  const [selectedDate, setSelectedDate] = useState(() => toISODate(new Date()));
  const [dayData, setDayData] = useState(null); // response of getTimesheetDay
  const [dayLoading, setDayLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState(null); // { task } while the task form is open
  const [busy, setBusy] = useState(false); // delete / submit in progress
  const [managers, setManagers] = useState({ options: [], defaultCode: "", deptName: "" });
  const [detailsTask, setDetailsTask] = useState(null); // task shown read-only (past days)
  const [viewMonth, setViewMonth] = useState(() => selectedDate.slice(0, 7)); // "YYYY-MM" shown on the calendar
  const [monthDays, setMonthDays] = useState({}); // getTimesheetMonth days

  /* ---------------- load the selected day ---------------- */
  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        setDayLoading(true);
        const res = await getTimesheetDay(selectedDate, { signal: controller.signal });
        if (!res?.status) throw apiError(res, "Unable to load the timesheet.");
        setDayData(res.data);
      } catch (error) {
        if (controller.signal.aborted) return;
        setDayData(null);
        handleError(error, { context: "Load timesheet day", fallback: "Unable to load the timesheet." });
      } finally {
        if (!controller.signal.aborted) setDayLoading(false);
      }
    };

    load();
    return () => controller.abort();
  }, [selectedDate, reloadKey]);

  /* ---------------- task progress of the month on the calendar ---------------- */
  useEffect(() => {
    const controller = new AbortController();

    getTimesheetMonth(viewMonth, { signal: controller.signal })
      .then((res) => {
        if (!res?.status) throw apiError(res, "Unable to load the month's timesheet.");
        setMonthDays(res.data?.days || {});
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setMonthDays({});
        handleError(error, { context: "Load timesheet month", fallback: "Unable to load the month's timesheet." });
      });

    return () => controller.abort();
  }, [viewMonth, reloadKey]);

  const dayMarks = Object.fromEntries(
    Object.entries(monthDays).map(([date, info]) => [
      date,
      {
        className: TS_DAY_MARK[info.state]?.className,
        tooltip: `${info.completed} of ${info.total} task(s) completed`,
      },
    ]),
  );

  /* ---------------- reporting managers (once) ---------------- */
  useEffect(() => {
    const controller = new AbortController();

    getTimesheetManagers({ signal: controller.signal })
      .then((res) => {
        if (!res?.status) throw apiError(res, "Unable to load the reporting managers.");
        setManagers({
          options: res.data?.options || [],
          defaultCode: res.data?.defaultCode || "",
          deptName: res.data?.deptName || "",
        });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        handleError(error, { context: "Load reporting managers", fallback: "Unable to load the reporting managers." });
      });

    return () => controller.abort();
  }, []);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const tasks = dayData?.tasks || [];
  const editable = Boolean(dayData?.editable); // today, or yesterday before 10:30 AM (decided by the server)
  const day = dayData?.day;
  const cutoff = dayData?.cutoff || "10:30 AM the next day"; // when this day locks (from the server)
  const isSubmitted = day?.status === "S";
  // Submitted earlier, then changed: back to Draft and needs submitting again.
  const needsResubmit = day?.status === "D" && Boolean(day?.submittedOn);

  /* ---------------- actions ---------------- */
  const handleDelete = async (task) => {
    // A task that isn't Completed gets a warning: deleting it also stops it being carried forward.
    const notCompleted = task.taskStatus !== TS_TASK_COMPLETED;
    const confirmed = await confirmAction(
      "Delete Task",
      notCompleted
        ? `"${task.title}" is not completed yet (${task.taskStatusText}). Do you still want to delete it?`
        : `Delete "${task.title}"?`,
      notCompleted
        ? {
            note: task.carriedFrom
              ? "This task was carried forward from an earlier day. Once deleted, it will no longer be carried forward. To keep it, mark it as Completed when it's done instead."
              : "Once deleted, it will not be carried forward to the next working day.",
          }
        : {},
    );
    if (!confirmed) return;

    try {
      setBusy(true);
      const res = await deleteTimesheetTask(task.id);
      if (!res?.status) throw apiError(res, "Unable to delete the task.");
      notifySuccess(res.message || "Task deleted successfully.");
      reload();
    } catch (error) {
      handleError(error, { context: "Delete timesheet task", fallback: "Unable to delete the task." });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDay = async () => {
    const confirmed = await confirmAction(
      "Submit Timesheet",
      `Submit ${tasks.length} task(s) for ${toDMYDate(isoToDate(selectedDate))}? You can't change it after submitting.`,
      { note: `Note: You can add, change and submit this day's tasks only till ${cutoff}. Any change after submitting has to be submitted again.` },
    );
    if (!confirmed) return;

    try {
      setBusy(true);
      const res = await submitTimesheet(selectedDate);
      if (!res?.status) throw apiError(res, "Unable to submit the timesheet.");
      notifySuccess(res.message || "Timesheet submitted successfully.");
      reload();
    } catch (error) {
      handleError(error, { context: "Submit timesheet", fallback: "Unable to submit the timesheet." });
    } finally {
      setBusy(false);
    }
  };

  const handleViewDocument = (task) =>
    openTimesheetDocument(task.id).catch((error) =>
      handleError(error, { context: "Open timesheet document", fallback: "Unable to open the document." }),
    );

  /* ---------------- table ---------------- */
  const columns = [
    {
      header: "#",
      body: (row, options) => options.rowIndex + 1,
      style: { width: "40px" },
    },
    // Short columns have fixed widths (header + sort icon fit), Task / Document share the width in %,
    // and Description takes the rest.
    { field: "project", header: "Project", sortable: true, body: (row) => row.project || "-", style: { width: "95px" } },
    { field: "category", header: "Category", sortable: true, style: { width: "110px" } },
    {
      field: "title",
      header: "Task",
      body: (row) => (
        <div className="timesheet-text-cell">
          <span className="fw-semibold">{row.title}</span>
          {row.helpdeskNo && (
            <div className="small text-muted">
              <i className="ti ti-headset me-1" />
              Helpdesk ticket {row.helpdeskNo}
            </div>
          )}
          {row.carriedFrom && (
            <div className="small text-muted">
              <i className="ti ti-arrow-forward-up me-1" />
              Carried forward from {row.carriedFromDate ? toDMYDate(isoToDate(row.carriedFromDate)) : "an earlier day"}
            </div>
          )}
        </div>
      ),
      style: { width: "17%" },
    },
    {
      // Takes the remaining width; one line with "..." and the full text on hover.
      field: "description",
      header: "Description",
      style: { minWidth: "120px" },
      body: (row) =>
        row.descriptionText ? (
          <OverlayTrigger
            placement="top"
            overlay={<Tooltip className="timesheet-desc-tooltip">{row.descriptionText}</Tooltip>}
          >
            <div className="timesheet-desc-cell" tabIndex={0}>{row.descriptionText}</div>
          </OverlayTrigger>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      header: "Document",
      body: (row) =>
        row.documentName ? (
          <button
            type="button"
            className="btn btn-link btn-sm p-0 text-start timesheet-doc-link"
            onClick={(event) => {
              event.stopPropagation(); // not the row click (details popup)
              handleViewDocument(row);
            }}
            title={`Open ${row.documentName}`}
          >
            <i className="ti ti-paperclip me-1" />
            {row.documentName}
          </button>
        ) : (
          <span className="text-muted">-</span>
        ),
      style: { width: "8%" },
    },
    {
      // Missing on carried-forward tasks until the employee edits them.
      field: "timeMinutes",
      header: "Time",
      sortable: true,
      body: (row) =>
        row.timeText ? row.timeText : <span className={editable ? "text-danger small" : "text-muted"}>{editable ? "Not entered" : "-"}</span>,
      style: { width: "70px" },
    },
    {
      field: "taskStatus",
      header: "Status",
      sortable: true,
      // nowrap: "Completed" / "In Progress" stay on one line
      body: (row) => (
        <span className="text-nowrap">
          <Badge text={row.taskStatusText} className={taskStatusBadge(row.taskStatus)} />
        </span>
      ),
      style: { width: "120px" },
    },
    ...(editable
      ? [
          {
            header: "Action",
            body: (row) => (
              <SDLActionButtons
                row={row}
                actions={[
                  { key: "edit", label: "Edit task", onClick: (task) => setModal({ task }), disabled: () => busy },
                  { key: "delete", label: "Delete task", onClick: handleDelete, disabled: () => busy },
                ]}
              />
            ),
            style: { width: "90px" },
          },
        ]
      : []),
  ];

  return (
    <div className="timesheet-page">
      {(dayLoading || busy) && <EportalPageLoader />}

      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>Daily Timesheet</h4>
          </div>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "Daily Timesheet" }]} />
      </div>

      <ActivityPageLayout
        calendarTitle="Select Date"
        calendarSubtitle="Select a day to fill or view its timesheet"
        calendar={
          <SDLCalendar
            mode="inline"
            value={isoToDate(selectedDate)}
            maxDate={new Date()}
            allowAllDates /* work done on a holiday / weekly off can be logged too */
            dayMarks={dayMarks}
            onMonthChange={(first) => setViewMonth(toISODate(first).slice(0, 7))}
            legendItems={TS_LEGEND}
            openModal={({ modalDate }) => modalDate && setSelectedDate(toISODate(new Date(modalDate)))}
          />
        }
      >
        <ActivitySectionHead
          title={
            <span className="d-flex align-items-center flex-wrap gap-2">
              Timesheet for {toDMYDate(isoToDate(selectedDate))}
              {day && <Badge text={day.statusText} className={TS_DAY_STATUS_BADGE[day.status]} />}
            </span>
          }
          subtitle={
            `${tasks.length} task(s)` +
            (dayData?.totalTime ? ` · ${dayData.totalTime}` : "") +
            (isSubmitted && day?.submittedOn ? ` · submitted on ${day.submittedOn}` : "")
          }
          actions={
            editable && (
              <div className="d-flex gap-2 flex-wrap">
                <button type="button" className="btn btn-primary" onClick={() => setModal({ task: null })} disabled={busy || dayLoading}>
                  <i className="ti ti-plus me-1" />
                  Add Task
                </button>
                {isSubmitted ? (
                  <button type="button" className="btn btn-success" disabled title="Change a task to submit again">
                    <i className="ti ti-circle-check me-1" />
                    Submitted
                  </button>
                ) : (
                  <button type="button" className="btn btn-success" onClick={handleSubmitDay} disabled={busy || dayLoading || !tasks.length}>
                    <i className="ti ti-send me-1" />
                    {needsResubmit ? "Submit Again" : "Submit Day"}
                  </button>
                )}
              </div>
            )
          }
        />

        {dayData && !editable && dayData.lockReason && (
          <div className="alert alert-info py-2 mb-3">{dayData.lockReason}</div>
        )}
        {editable && needsResubmit && (
          <div className="alert alert-warning py-2 mb-3">
            You changed this timesheet after submitting it. Please submit it again before {cutoff}.
          </div>
        )}
        {editable && !needsResubmit && (
          <div className="text-muted small mb-2">
            <i className="ti ti-clock me-1" />
            You can add, edit and submit this day's tasks until {cutoff}
            {isSubmitted ? "; any change will need to be submitted again." : "."}
          </div>
        )}
        {editable && dayData?.carried > 0 && (
          <div className="alert alert-info py-2 mb-3">
            {dayData.carried} unfinished task(s) from your last working day were carried forward. Update their status
            and submit the timesheet.
          </div>
        )}
        {editable && dayData?.helpdeskAdded > 0 && (
          <div className="alert alert-info py-2 mb-3">
            {dayData.helpdeskAdded} Helpdesk ticket(s) assigned to you were added as tasks. Fill in the project and time
            taken, and keep the status up to date until the work is done.
          </div>
        )}
        {editable && dayData?.helpdeskDone > 0 && (
          <div className="alert alert-success py-2 mb-3">
            {dayData.helpdeskDone} task(s) were marked Completed because their Helpdesk ticket is resolved or closed.
            Enter the time taken before you submit.
          </div>
        )}
        {day?.authRemarks && <div className="alert alert-warning py-2 mb-3">Remarks: {day.authRemarks}</div>}
        {!editable && tasks.length > 0 && (
          <div className="text-muted small mb-2">
            <i className="ti ti-hand-click me-1" />
            Click a task to view its details.
          </div>
        )}

        <SDLDataTable
          data={tasks}
          columns={columns}
          className="eportal-fit-table"
          tableStyle={{ width: "100%", minWidth: "100%", tableLayout: "fixed" }}
          scrollable={false}
          onRowClick={
            editable
              ? undefined
              : (event) =>
                  event?.data &&
                  setDetailsTask({
                    ...event.data,
                    date: selectedDate,
                    dayStatus: day?.status,
                    dayStatusText: day?.statusText,
                    submittedOn: day?.submittedOn,
                  })
          }
          emptyMessage={dayLoading ? " " : editable ? 'No tasks yet. Click "Add Task" to log your work.' : "No tasks were logged for this day."}
        />
      </ActivityPageLayout>

      {detailsTask && <TimesheetTaskDetailsModal task={detailsTask} onClose={() => setDetailsTask(null)} />}

      {modal && (
        <TimesheetTaskModal
          date={selectedDate}
          task={modal.task}
          projects={dayData?.projects || []}
          categories={dayData?.categories || []}
          statuses={dayData?.statuses || []}
          managers={managers}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            reload();
          }}
        />
      )}
    </div>
  );
};

export default Timesheet;
