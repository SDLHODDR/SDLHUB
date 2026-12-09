import SDLActionButtons from "../../../../shared/components/buttons/SDLActionButtons"; // adjust to match your real relative path
import { getOutdoorDutyActions } from "./outdoorDutyActions"; // adjust path
import { IconWithTooltip } from "../tooltipHelper";
import { formatDashDate } from "../../../../shared/utils/formatUtils";
import Badge from "../../../../shared/components/Badge";

export const outdoorDutyColumns = (handlers) => {
  const actions = getOutdoorDutyActions(handlers);

  return [
    {
      header: "Date",
      sortable: true,
      body: (rowData) => formatDashDate(rowData.asonDate),
    },
    {
      field: "outType",
      header: "Out Type",
      sortable: true,
      style: { width: "150px", whiteSpace: "nowrap" },
    },
    {
      header: "Created On",
      sortable: true,
      body: (rowData) => formatDashDate(rowData.createdOn),
    },
    {
      field: "remarks",
      header: "Remarks",
      body: (rowData) => {
        const text = rowData?.remarks || "-";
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
      body: (rowData) => {
        const hasAuthRemark = rowData?.status === "R" && rowData?.authremarks;
        const badge = hasAuthRemark ? (
          <IconWithTooltip text={rowData.authremarks}>
            <Badge text={rowData.statusText} className={`badge-${rowData.statusColor}`} />
          </IconWithTooltip>
        ) : (
          <Badge text={rowData.statusText} className={`badge-${rowData.statusColor}`} />
        );

        // Post meeting remarks progress (approved requests)
        let note = null;
        if (rowData?.status === "A") {
          if (!rowData.postremarks) {
            // Post meeting remarks open on the duty date (Update Remarks button)
            const notYet = Number.isFinite(rowData.dateTimePass) && rowData.dateTimePass > 0;
            note = notYet
              ? { text: `Post remarks from ${formatDashDate(rowData.asonDate)}`, cls: "text-muted" }
              : { text: "Post remarks pending", cls: "text-warning" };
          }
          else if (rowData.reviewStatus === "pending") note = { text: "Awaiting manager review", cls: "text-info" };
          else if (rowData.reviewStatus === "read" && rowData.postTaskOpen)
            note = { text: `Read by manager${rowData.readOn ? ` on ${rowData.readOn}` : ""}`, cls: "text-success" };
          else if (rowData.reviewStatus === "read" || rowData.postTaskClosed) note = { text: "Task closed", cls: "text-muted" };
        }

        return (
          <div>
            {badge}
            {note && <div className={`small mt-1 ${note.cls}`}>{note.text}</div>}
          </div>
        );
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