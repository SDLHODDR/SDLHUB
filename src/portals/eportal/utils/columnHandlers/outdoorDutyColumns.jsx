import SDLActionButtons from "../../../../shared/components/buttons/SDLActionButtons"; // adjust to match your real relative path
import { getOutdoorDutyActions } from "./outdoorDutyActions"; // adjust path
import { IconWithTooltip } from "../tooltipHelper";
import { formatDashDate } from "../../../../shared/utils/formatUtils";
import Badge from "../../../../shared/components/Badge";

/* What the status still needs: why it was rejected, or how far the post meeting remarks
   of an approved request are. null when there is nothing to say. */
const statusNote = (row) => {
  if (row?.status === "R") {
    const reason = String(row.authremarks || "").trim();
    return reason && reason !== "_" ? { text: reason, tone: "rejected" } : null; // "_" = no remark
  }
  if (row?.status !== "A") return null;

  if (!row.postremarks && row.postTaskClosed && !row.postTaskOpen) return { text: "Closed without remarks", tone: "muted" };
  if (!row.postremarks) {
    // Post meeting remarks open on the duty date (Update Remarks button)
    const notYet = Number.isFinite(row.dateTimePass) && row.dateTimePass > 0;
    return notYet
      ? { text: `Post remarks from ${formatDashDate(row.asonDate)}`, tone: "muted" }
      : { text: "Post remarks pending", tone: "pending" };
  }
  if (row.reviewStatus === "pending") return { text: "Awaiting manager review", tone: "waiting" };
  if (row.reviewStatus === "read" && row.postTaskOpen) {
    return { text: `Read by manager${row.readOn ? ` on ${row.readOn}` : ""}`, tone: "read" };
  }
  if (row.reviewStatus === "read" || row.postTaskClosed) return { text: "Task closed", tone: "muted" };
  return null;
};

export const outdoorDutyColumns = (handlers) => {
  const actions = getOutdoorDutyActions(handlers);

  return [
    {
      header: "Date",
      sortable: true,
      style: { width: "13%" },
      body: (rowData) => formatDashDate(rowData.asonDate),
    },
    {
      field: "outType",
      header: "Out Type",
      sortable: true,
      style: { width: "15%" },
    },
    {
      header: "Created On",
      sortable: true,
      style: { width: "13%" },
      body: (rowData) => formatDashDate(rowData.createdOn),
    },
    {
      field: "remarks",
      header: "Remarks",
      style: { width: "15%" },
      body: (rowData) => {
        const text = String(rowData?.remarks || "").trim() || "-";
        const trimmed = text.length > 15 ? `${text.substring(0, 15)}...` : text;
        return (
          <div className="remarks-wrapper">
            <div className="remarks-main" title={text}>
              {trimmed}
            </div>
          </div>
        );
      },
    },
    {
      field: "statusText",
      header: "Status",
      style: { width: "12%" },
      body: (rowData) => (
        <Badge text={rowData.statusText} className={`badge-${rowData.statusColor}`} />
      ),
    },
    {
      key: "col_status_details",
      header: "Status Details",
      style: { width: "20%" },
      body: (rowData) => {
        const note = statusNote(rowData);
        if (!note) return <span className="text-muted">-</span>;
        const text = <span className={`od-list-note is-${note.tone}`}>{note.text}</span>;
        return note.tone === "rejected" ? <IconWithTooltip text={note.text}>{text}</IconWithTooltip> : text;
      },
    },
    {
      key: "col_actions",
      header: "Actions",
      sortable: false,
      body: (rowData) => {
        const visibleActions = actions.filter((a) => !a.show || a.show(rowData));

        return (
            <div className="d-flex align-items-center justify-content-start gap-2" style={{ minWidth: "90px" }}>
                {visibleActions.length > 0 ? (
                <SDLActionButtons row={rowData} actions={actions} align="start" />
                ) : (
                <span className="text-muted">-</span>
                )}
            </div>
        );
      },
      // left-aligned: the first button sits in the same place on every row
      style: { width: "120px", textAlign: "left" },
      bodyStyle: { textAlign: "left" },
    },
  ];
};