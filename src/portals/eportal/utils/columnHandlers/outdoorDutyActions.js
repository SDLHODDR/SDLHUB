export const getOutdoorDutyActions = ({
  sendAuth,
  resendAuth,
  updateRemarks,
  closeTicketGP,
  viewGP,
  closePostTask,
}) => [
  {
    key: "view",
    label: "View",
    icon: "ti ti-eye",
    className: "btn-outline-primary",
    // As the old ePortal: View once the post meeting remarks have been submitted.
    show: (row) => !!row.postremarks,
    onClick: (row) => viewGP?.(row),
  },
  {
    key: "resendAuth",
    label: "Resend Auth",
    icon: "ti ti-refresh",
    className: "btn-outline-primary",
    show: (row) => row.status?.trim()?.toUpperCase() === "R",
    onClick: (row) => resendAuth(row.id),
  },
  {
    key: "updateRemarks",
    label: "Update Remarks",
    icon: "ti ti-message-plus",
    className: "btn-outline-primary",
    show: (row) => {
      const status = row.status?.trim()?.toUpperCase();
      // Flow: post meeting remarks once the request is approved, on or after the duty date
      return !row.postremarks && status === "A" && Number.isFinite(row.dateTimePass) && row.dateTimePass <= 0 && !!row.outType;
    },
    onClick: (row) => updateRemarks(row),
  },
  {
    key: "closePostTask",
    label: "Close Task (remarks read by manager)",
    icon: "ti ti-circle-check",
    className: "btn-outline-success",
    // Flow: the employee closes the task after the manager has marked the remarks as read
    show: (row) => !!row.postremarks && row.postTaskOpen && row.reviewStatus === "read",
    onClick: (row) => closePostTask?.(row.id),
  },
  {
    key: "sendAuth",
    label: "Send for Auth",
    icon: "ti ti-send",
    className: "btn-outline-primary",
    show: (row) => row.status?.trim()?.toUpperCase() === "N",
    onClick: (row) => sendAuth(row.id),
  },
  {
    key: "closeTicket",
    label: "Close Ticket",
    icon: "ti ti-x",
    className: "btn-outline-danger",
    show: (row) => {
      const status = row.status?.trim()?.toUpperCase();
      // Old ePortal (gatepass.php): Approved, Rejected or In Process requests
      // can be closed (cancelled) until the outdoor duty date has passed.
      return ["A", "R", "T"].includes(status) && Number.isFinite(row.dateTimePass) && row.dateTimePass >= 0;
    },
    onClick: (row) => closeTicketGP(row.id),
  },
];