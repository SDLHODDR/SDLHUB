import { notifyWarning } from "../../../shared/services/alertService"; // adjust path to match your project

export const OUT_TYPE_LABELS = {
  OI: "In/Out same day",
  OD: "Out for full day",
  FO: "First Half Out",
  SO: "Second Half Out",
  FW: "Field Work",
  TO: "Tour",
};

// Shared guard — used by every clickable cell instead of calling openModal directly.
// The employee's "Outdoor Duty Post Remarks" task (22) is acted on in the Outdoor Duty
// page: open it there on that request (submit the remarks, or close the task).
export const handleRowClick = (e, rowData, openModal, navigate) => {
  const isPostRemarksTask =
    rowData?.TASK_ID == 22 || (rowData?.REQUEST_TYPE && rowData.REQUEST_TYPE.trim() === "POSTREMARKS");
  if (isPostRemarksTask) {
    if (navigate && rowData?.TRAN_CODE) {
      navigate(`/eportal/gatepass?task=${encodeURIComponent(rowData.TRAN_CODE)}`);
      return;
    }
    notifyWarning(
      rowData?.DETAILS?.POST_REMARKS
        ? "Your manager has read your Post Meeting Remarks. Please close the task in the Outdoor Duty page."
        : "Kindly submit your Post Meeting Remarks in Outdoor Duty page",
      "Action Required"
    );
    return;
  }
  openModal(rowData);
};

export const getOutdoorDutyAuthorizationColumns = (openModal, formatDashDate) => [
  {
    header: "Created On",
    style: { width: "11%" },
    body: (rowData) => formatDashDate(rowData.CREATED_ON),
  },
  {
    header: "Created By",
    style: { width: "17%" },
    body: (rowData) => rowData?.CREATED_BY || "-",
  },
  {
    header: "Outdoor Date",
    style: { width: "11%" },
    body: (rowData) => formatDashDate(rowData.GPASS_DATE) || "-",
  },
  {
    header: "Out Type",
    style: { width: "13%" },
    body: (rowData) => OUT_TYPE_LABELS[rowData?.OUT_TYPE] || rowData?.OUT_TYPE || "-",
  },
  {
    field: "REMARKS",
    header: "Remarks",
    style: { width: "48%" },
    body: (rowData) => {
      const text = rowData?.REMARKS || "-";
      // Review rows on the Outdoor Duty page: say what they are
      const tag =
        String(rowData?.TASK_ID) === "21"
          ? { text: "Review Outdoor Duty Post Remarks", cls: "bg-info-transparent text-info" }
          : String(rowData?.TASK_ID) === "22"
            ? { text: "Outdoor Duty Post Remarks", cls: "bg-warning-transparent text-warning" }
            : null;
      // Up to two lines in the wider column, then "..."; full text on hover.
      return (
        <div className="remarks-wrapper">
          {tag && <span className={`badge ${tag.cls} mb-1`}>{tag.text}</span>}
          <div
            className="remarks-main"
            title={text}
            style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-word" }}
          >
            {text}
          </div>
        </div>
      );
    },
  },
];