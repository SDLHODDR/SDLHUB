import { useState, useEffect, useMemo } from "react";
import SDLCalendar from "../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../shared/components/datatable/SDLSearch";

import {
  getConferenceYearlyBookings,
  exportToExcelCBRData,
} from "../services/conferenceService";
import { handleError } from "../../../shared/services/errorHandler";
import ExportExcelButton from "../../../shared/components/buttons/ExportExcelButton";
import ResetButton from "../../../shared/components/buttons/ResetButton";
import { notifyWarning } from "../../../shared/services/alertService";

// Date <-> "YYYY-MM-DD" (local time, no UTC shift).
const toYmd = (d) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "";
const fromYmd = (s) => {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const ConferenceYearlyBookings = ({ onClose }) => {
  const [bookings, setBookings] = useState([]);
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState(""); // "YYYY-MM-DD", inclusive
  const [toDate, setToDate] = useState("");
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);

  /* ================= FETCH DATA ================= */

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);

      try {
        const res = await getConferenceYearlyBookings();

        if (res.status) {
          setBookings(res.data || []);
        } else {
          setBookings([]);
        }
      } catch (error) {
        handleError(error, { context: "Load yearly conference bookings", fallback: "Unable to load yearly bookings." });
        setBookings([]);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  /* ================= DATE RANGE + SEARCH FILTER ================= */

  const filteredBookings = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const ymd = b.YMD || "";
      if (fromDate && ymd < fromDate) return false;
      if (toDate && ymd > toDate) return false;
      if (!keyword) return true;
      return [b.ROOM_LABEL, b.BOOK_BY_NAME, b.DIVSN_DESC, b.REMARKS, b.FACILITIES, b.DT, b.STARTTIME]
        .some((v) => (v || "").toLowerCase().includes(keyword));
    });
  }, [bookings, search, fromDate, toDate]);

  const hasFilter = Boolean(search.trim() || fromDate || toDate);

  const clearFilters = () => {
    setSearch("");
    setFromDate("");
    setToDate("");
  };

  /* ================= EXPORT ================= */

  // Exports exactly the rows on screen: the date range goes to the server, and with a
  // text search the matching ids too.
  const handleExport = async () => {
    if (hasFilter && filteredBookings.length === 0) {
      notifyWarning("No bookings match the selected dates / search. Nothing to export.");
      return;
    }
    const byIds = search.trim() !== "";
    try {
      setExporting(true);
      await exportToExcelCBRData({
        from: fromDate || null,
        to: toDate || null,
        byIds,
        ids: byIds ? filteredBookings.map((row) => row.ID) : [],
      });
    } catch (error) {
      handleError(error, { context: "Export conference bookings", fallback: "Unable to export the bookings." });
    } finally {
      setExporting(false);
    }
  };

const columns = [
  {
    field: "ROOM_LABEL",
    header: "Room",
    sortable: true,
    style: { minWidth: "100px" },
  },
  {
    field: "DT",
    header: "Date",
    sortable: true,
    sortField: "YMD", // sort by the real date, not the "DD-Mon-YYYY" text
    style: { width: "130px" },
  },
  {
    field: "STARTTIME",
    header: "Start Time",
    sortable: true,
    style: { width: "120px" },
  },
  {
    field: "ENDTIME",
    header: "End Time",
    sortable: true,
    style: { width: "120px" },
  },
  {
    field: "BOOK_BY_NAME",
    header: "Booked By",
    sortable: true,
    style: { minWidth: "180px" },
  },
  {
    field: "NOOF_ATTD",
    header: "Attendees",
    sortable: true,
    style: {
      width: "110px",
      textAlign: "center",
    },
  },
  {
    field: "FACILITIES",
    header: "Facilities",
    style: { minWidth: "200px" },
  },
  {
    field: "DIVSN_DESC",
    header: "Division",
    sortable: true,
    style: { minWidth: "180px" },
  },
  {
    field: "REMARKS",
    header: "Remarks",
    body: (row) => (
      <span title={row.REMARKS}>
        {row.REMARKS?.length > 40
          ? `${row.REMARKS.substring(0, 40)}...`
          : row.REMARKS}
      </span>
    ),
    style: { minWidth: "250px", textAlign: "left" },
  },
];

  return (
    <>
      <div className="modal fade show" style={{ display: "block" }}>
        <div className="modal-dialog modal-xl modal-dialog-scrollable">
          <div className="modal-content">
            {/* HEADER */}

            <div className="modal-header">
              <h5 className="modal-title fw-bold">
                All Conference Bookings (Yearly)
              </h5>

              <button
                type="button"
                className="close"
                aria-label="Close"
                onClick={onClose}
              >
                <span aria-hidden="true">&times;</span>
              </button>
            </div>

            {/* TOOLBAR */}

            <div className="p-3 border-bottom">
              <div className="row g-2 align-items-end">
                <div className="col-6 col-md-auto">
                  <label className="form-label small mb-1">From Date</label>
                  <div style={{ width: 160 }}>
                    <SDLCalendar
                      value={fromYmd(fromDate)}
                      onChange={(d) => setFromDate(toYmd(d))}
                      maxDate={fromYmd(toDate) || undefined}
                      allowAllDates
                      showHolidays={false}
                    />
                  </div>
                </div>
                <div className="col-6 col-md-auto">
                  <label className="form-label small mb-1">To Date</label>
                  <div style={{ width: 160 }}>
                    <SDLCalendar
                      value={fromYmd(toDate)}
                      onChange={(d) => setToDate(toYmd(d))}
                      minDate={fromYmd(fromDate) || undefined}
                      allowAllDates
                      showHolidays={false}
                    />
                  </div>
                </div>
                <div className="col-12 col-md-auto">
                  <SDLSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search room, name, division..."
                    className="mb-0"
                  />
                </div>
                <div className="col-auto">
                  <ResetButton onClick={clearFilters} disabled={!hasFilter} />
                </div>
                <div className="col-12 col-md text-md-end">
                  <ExportExcelButton onClick={handleExport} disabled={loading} busy={exporting} />
                  {hasFilter && !loading && (
                    <div className="small text-muted mt-1">
                      {filteredBookings.length} of {bookings.length} bookings will be exported
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* TABLE */}

            <div className="modal-body">
              <SDLDataTable
              data={filteredBookings}
              columns={columns}
              loading={loading}
              rows={10}
              paginator
              rowsPerPageOptions={[10, 25, 50, 100]}
              removableSort
              dataKey="ID"
              emptyMessage="No conference bookings found"
              tableStyle={{ minWidth: "1500px" }}
            />
            </div>
          </div>
        </div>
      </div>

      <div className="modal-backdrop fade show"></div>
    </>
  );
};

export default ConferenceYearlyBookings;
