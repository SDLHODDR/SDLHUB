import { outdoorDutyFiles } from "../utils/outdoorDutyFiles";
import { notifyWarning } from "../../../shared/services/alertService"; // adjust path to match your project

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

// The employee's own post remarks task (22) asks for one of two things.
const taskColumn = {
  key: "task",
  header: "Action Needed",
  style: { width: "19%" },
  body: (rowData) =>
    rowData?.POST_REMARKS ? (
      <span className="od-task"><i className="ti ti-circle-check" aria-hidden="true" />Close Task</span>
    ) : (
      <span className="od-task"><i className="ti ti-message-plus" aria-hidden="true" />Add Post Remarks</span>
    ),
};

// Post remarks reviews (21): shows which ones have files, so they can be opened before
// marking many as read together.
const attachmentsColumn = {
  key: "attachments",
  header: "Attachments",
  style: { width: "14%" },
  body: (rowData) => {
    const count = outdoorDutyFiles(rowData.TRAN_CODE, rowData.POST_REMARKS_DOC).length;
    return count ? (
      <span className="od-files" title="Click the row to open the attachments">
        <i className="ti ti-paperclip" aria-hidden="true" />
        {count} {count === 1 ? "file" : "files"}
      </span>
    ) : (
      <span className="text-muted">None</span>
    );
  },
};

/* taskId: the page's task (349 requests, 21 post remarks reviews, 22 the employee's own). */
export const getOutdoorDutyAuthorizationColumns = (openModal, formatDashDate, taskId) => [
  ...(taskId === "22" ? [taskColumn] : []),
  // Task 22 (the employee's own post remarks) is opened by the manager when approving the
  // request: its CREATED_BY / CREATED_ON are the approver and the approval date.
  {
    header: taskId === "22" ? "Approved On" : "Created On",
    style: { width: "11%" },
    body: (rowData) => formatDashDate(rowData.CREATED_ON),
  },
  {
    header: taskId === "22" ? "Approved By" : "Created By",
    style: { width: "15%" },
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
    body: (rowData) => rowData?.OUT_TYPE_TEXT || rowData?.OUT_TYPE || "-",
  },
  ...(taskId === "21" ? [attachmentsColumn] : []),
  {
    field: "REMARKS",
    header: "Remarks",
    style: { width: { 22: "31%", 21: "36%" }[taskId] || "50%" },
    body: (rowData) => {
      const text = rowData?.REMARKS || "-";
      // Up to two lines in the wider column, then "..."; full text on hover.
      return (
        <div className="remarks-wrapper">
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