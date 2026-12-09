/*
 * Ticket Booking Authorization list. Rows are grouped by the person travelling (the group
 * header shows the name and the whole route), so each row shows one ticket's journey details:
 * enough to authorize a trip together without opening every request.
 */

const MODE_ICON = { Flight: "ti-plane", Train: "ti-train", Bus: "ti-bus" };

const dash = (value) => (value === undefined || value === null || value === "" ? "-" : value);

export const getTicketBookingAuthorizationColumns = (formatDashDate, { isSelected, toggleSelected }) => [
  {
    key: "select",
    headerClassName: "la-select-th",
    style: { width: "44px", textAlign: "center" },
    header: "",
    body: (row) => (
      <div className="la-select-cell" onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          checked={isSelected(row)}
          onChange={() => toggleSelected(row)}
          aria-label={`Select ticket ${row.TRVL_FROM_LOC || ""} to ${row.TRVL_TO_LOC || ""}`}
        />
      </div>
    ),
  },
  {
    header: "Travel Date",
    style: { width: "11%" },
    body: (row) => <span className="fw-semibold">{formatDashDate(row.TRVL_DATE) || "-"}</span>,
  },
  {
    header: "Journey",
    style: { width: "20%" },
    body: (row) => (
      <span className="tba-route">
        {dash(row.TRVL_FROM_LOC)}
        <i className="ti ti-arrow-right mx-1" aria-hidden="true" />
        {dash(row.TRVL_TO_LOC)}
      </span>
    ),
  },
  {
    header: "Mode / Class",
    style: { width: "13%" },
    body: (row) => (
      <span className="text-nowrap">
        {row.TRVL_MODE && <i className={`ti ${MODE_ICON[row.TRVL_MODE] || "ti-ticket"} me-1 tba-mode-icon`} aria-hidden="true" />}
        {dash(row.TRVL_MODE)}
        {row.TRVL_CLASS && <span className="tba-class">{row.TRVL_CLASS}</span>}
      </span>
    ),
  },
  {
    header: "Dep – Arr",
    style: { width: "11%", whiteSpace: "nowrap" },
    body: (row) =>
      row.TTNT_DEPR_TIME || row.TTNT_ARVL_TIME
        ? `${dash(row.TTNT_DEPR_TIME)} – ${dash(row.TTNT_ARVL_TIME)}`
        : "-",
  },
  {
    header: "Flight / Train",
    style: { width: "14%" },
    body: (row) => (
      <div className="text-truncate" title={[row.TRVL_FT_NAME, row.TRVL_FT_NO].filter(Boolean).join(" ")}>
        {dash(row.TRVL_FT_NAME)}
        {row.TRVL_FT_NO && <small className="text-muted ms-1">{row.TRVL_FT_NO}</small>}
      </div>
    ),
  },
  {
    header: "Requested",
    style: { width: "13%" },
    body: (row) => (
      <div className="lh-sm">
        <div>{row?.CREATED_BY || "-"}</div>
        <small className="text-muted">
          {formatDashDate(row.CREATED_ON)}
          {row.SITE_CODE ? ` · ${row.SITE_CODE}` : ""}
        </small>
      </div>
    ),
  },
  {
    field: "REMARKS",
    header: "Remarks",
    style: { width: "18%", maxWidth: 0 },
    body: (row) => {
      const text = row?.REMARKS || "-";
      // Cut by the column width (ellipsis), full text on hover.
      return (
        <div className="text-truncate" title={text}>
          {text}
        </div>
      );
    },
  },
];
