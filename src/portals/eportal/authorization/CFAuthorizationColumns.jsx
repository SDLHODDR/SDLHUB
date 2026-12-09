export const getCFColumns = (formatDashDate) => [
  {
    field: "empName",
    header: "Booked By",
    style: { width: "13%" },
    sortable: true,
  },
  {
    header: "Created On",
    style: { width: "10%" },
    body: (rowData) => formatDashDate(rowData.addedon) || "-",
    sortable: true,
  },
  {
    header: "Booking Date",
    style: { width: "10%" },
    body: (rowData) => formatDashDate(rowData.date) || "-",
    sortable: true,
  },
  {
    field: "startTime",
    header: "Start Time",
    style: { width: "9%", whiteSpace: "nowrap" },
  },
  {
    field: "duration",
    header: "Duration",
    style: { width: "8%" },
  },
  {
    field: "noofattd",
    header: "No of Attendees",
    style: { width: "9%" },
  },
  {
    field: "room",
    header: "Room",
    style: { width: "13%" },
  },
  {
    field: "siteCode",
    header: "Site Code",
    style: { width: "9%" },
  },
  {
    field: "remarks",
    header: "Reason",
    style: { width: "19%" },
  },
];
