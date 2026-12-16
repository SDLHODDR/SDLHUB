export const LeaveStartEndArr = {
  B: "Beginning Of The Day",
  M: "Middle Of The Day",
  E: "End Of The Day",
};

/* Whether the request can be approved in bulk; if not, why. Warnings do not stop it. */
const BulkApprovalCell = ({ state, check }) => {
  if (!state) return <span className="la-note">Checking...</span>;
  if (state === "closed") {
    return (
      <div className="la-bulk-cell">
        <span className="la-pill la-pill-muted">{check?.closed}</span>
        <small>Only the task is closed</small>
      </div>
    );
  }

  const exceptions = check?.exceptions || [];
  // "Balance · 1 day available" -> "Balance: 1 day available"
  const text = (exception) => exception.text.replace(" · ", ": ");
  const blocking = exceptions.filter((exception) => exception.blocksBulk);
  const warnings = exceptions.filter((exception) => !exception.blocksBulk);

  return (
    <div className="la-bulk-cell">
      <span className={`la-pill ${blocking.length ? "la-pill-danger" : "la-pill-ok"}`}>
        {blocking.length ? "Not possible" : "Possible"}
      </span>
      {blocking.map((exception) => (
        <small key={exception.type} className="is-block">
          {text(exception)}
        </small>
      ))}
      {warnings.map((exception) => (
        <small key={exception.type}>Note: {text(exception)}</small>
      ))}
    </div>
  );
};

export const getLeavesAuthorizationColumns = (openModal, formatDashDate) => [
  {
    header: "Created On",
    body: (rowData) => formatDashDate(rowData.CREATED_ON),
  },
  {
    header: "Created By",
    body: (rowData) => rowData.CREATED_BY,
  },
  {
    header: "From Date",
    body: (rowData) => rowData.DETAILS.LVE_DATE_FR,
  },
  {
    header: "To Date",
    body: (rowData) => rowData.DETAILS.LVE_DATE_TO,
  },
  {
    field: "LVE_START_ON",
    header: "Start",
    sortable: true,
    body: (rowData) => {
      const startOn = LeaveStartEndArr[rowData?.LVE_START_ON] || rowData?.LVE_START_ON || "-";
      return <span style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>{startOn}</span>;
    },
  },
  {
    field: "LVE_END_ON",
    header: "End",
    sortable: true,
    body: (rowData) => {
      const endOn = LeaveStartEndArr[rowData?.LVE_END_ON] || rowData?.LVE_END_ON || "-";
      return <span style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>{endOn}</span>;
    },
  },
  {
    field: "LVE_CODE",
    header: "Leave Type",
    sortable: true,
    body: (rowData) => rowData?.LVE_CODE || "-",
  },
  {
    field: "TOTAL_DAYS",
    header: "No. of Days",
    sortable: true,
    body: (rowData) => rowData?.TOTAL_DAYS || "-",
  },
  {
    field: "REMARKS",
    header: "Reason",
    body: (rowData) => {
      const text = rowData?.DETAILS?.REASON || "-";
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
    key: "bulk",
    header: "Bulk Approval",
    body: (rowData) => <BulkApprovalCell state={rowData.__state} check={rowData.__check} />,
  },
];
