import Badge from "../../../../shared/components/Badge";
import { ClampedText } from "../tooltipHelper";

/* "One" -> "One Day", "Two" -> "Two Days"; "Half Day" stays. */
const daysText = (value) => {
  const text = String(value || "").trim();
  if (!text || text === "-" || /day/i.test(text)) return text || "-";
  return `${text} ${/^one$/i.test(text) ? "Day" : "Days"}`;
};

export const leavesColumns = () => [
  {
    field: "LVE_CODE",
    header: "Type",
    sortable: true,
    // CL / SL / PL / OL / LWP, or Absent (a day with no attendance and no leave).
    style: { width: "8%" },
    body: (rowData) => (
      <span className={`leave-type${rowData.status === "AB" ? " is-absent" : ""}`}>{rowData.LVE_CODE}</span>
    ),
  },
  // The API already sends the dates as 16-Dec-2026.
  {
    header: "From Date",
    style: { width: "12%" },
    body: (rowData) => <span className="leave-nowrap">{rowData.LVE_DATE_FR || "-"}</span>,
  },
  {
    header: "To Date",
    style: { width: "12%" },
    body: (rowData) => <span className="leave-nowrap">{rowData.LVE_DATE_TO || "-"}</span>,
  },
  {
    field: "NO_DAYS",
    header: "Days",
    sortable: true,
    style: { width: "11%" },
    body: (rowData) => daysText(rowData.NO_DAYS),
  },
  {
    field: "REMARKS",
    header: "Reason",
    sortable: true,
    style: { width: "20%" },
    body: (rowData) => (
      <>
        {/* Added by HRMS itself, e.g. the month-end late-mark deduction: not applied for. */}
        {rowData.bySystem && (
          <span className="leave-system-tag" title="Added by the system (HRMS), not applied for">
            By system
          </span>
        )}
        {rowData.REMARKS && rowData.REMARKS !== "-" ? (
          <ClampedText text={rowData.REMARKS} className="leave-text" />
        ) : (
          !rowData.bySystem && "-"
        )}
      </>
    ),
  },
  {
    field: "statusText",
    header: "Status",
    style: { width: "13%" },
    body: (rowData) => <Badge text={rowData.statusText} className={`badge-${rowData.statusColor}`} />,
  },
  {
    // The remark the manager entered while rejecting the leave.
    field: "authremarks",
    header: "Rejection Remarks",
    style: { width: "24%" },
    body: (rowData) =>
      rowData.status === "R" && rowData.authremarks ? (
        <ClampedText text={rowData.authremarks} className="leave-text leave-reject-text" />
      ) : (
        <span className="text-muted">-</span>
      ),
  },
];
