import { useEffect, useMemo, useState } from "react";
import { getConferenceDayBookings } from "../services/conferenceService";
import { handleError } from "../../../shared/services/errorHandler";

/*
 * Conference Booking Authorization: every room's bookings on the requested day,
 * in one list, so the approver sees which rooms are occupied without picking
 * each room in the dropdown. Bookings that overlap the requested time are marked
 * "Clash"; rooms with no booking that day are listed as free and can be picked.
 */

const STATUS = {
  A: { label: "Approved", cls: "is-ok" },
  T: { label: "Pending", cls: "is-warn" },
  N: { label: "Not sent", cls: "" },
};

const toMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const ConferenceDayBookings = ({
  date,            // DD-MM-YYYY for the API
  dateLabel,       // as shown in the form
  transactionId,   // the booking being authorized (left out of the list)
  rooms = [],      // active rooms: { ID, ROOM_LABEL }
  selectedRoomId,
  reqStart,        // "HH:MM" requested start / end
  reqEnd,
  onPickRoom,
}) => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!date) return undefined;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open / date change
    setLoading(true);
    setError("");
    getConferenceDayBookings({ date, transactionId })
      .then((res) => {
        if (!alive) return;
        if (res?.status) {
          setBookings(Array.isArray(res.data) ? res.data : []);
        } else {
          setBookings([]);
          setError(res?.message || "Unable to load the day's bookings.");
        }
      })
      .catch((err) => {
        if (!alive) return;
        setBookings([]);
        handleError(err, {
          context: "Load day bookings",
          fallback: "Unable to load the day's bookings.",
          notify: false,
          onError: setError,
        });
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [date, transactionId]);

  const reqFrom = toMinutes(reqStart);
  const reqTo = toMinutes(reqEnd);

  const rows = useMemo(
    () =>
      bookings.map((b) => {
        const from = toMinutes(b.start);
        const to = toMinutes(b.end);
        const clash =
          reqFrom !== null && reqTo !== null && from !== null && to !== null &&
          from < reqTo && to > reqFrom;
        return { ...b, clash };
      }),
    [bookings, reqFrom, reqTo]
  );

  const freeRooms = useMemo(() => {
    const booked = new Set(bookings.map((b) => String(b.roomId)));
    return rooms.filter((r) => !booked.has(String(r.ID)));
  }, [bookings, rooms]);

  return (
    <div className="cfr-room-card cfr-day mb-3">
      <div className="cfr-room-head">
        <span className="cfr-room-title">
          <i className="ti ti-calendar-event me-1" aria-hidden="true" />
          Rooms booked on {dateLabel || "this date"}
        </span>
        {!loading && !error && (
          <span className="cfr-day-count">
            {rows.length} booking{rows.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      <div className="cfr-room-foot">
        {loading ? (
          <div className="text-muted small">
            <span className="spinner-border spinner-border-sm me-1" role="status" />
            Loading bookings...
          </div>
        ) : error ? (
          <div className="cfr-note is-danger">
            <i className="ti ti-alert-circle me-1" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : (
          <>
            {rows.length === 0 ? (
              <div className="cfr-note is-ok">
                <i className="ti ti-circle-check me-1" aria-hidden="true" />
                <span>No other bookings on this date: every room is free.</span>
              </div>
            ) : (
              <div className="table-responsive cfr-day-scroll">
                <table className="table table-sm cfr-avail-table mb-0">
                  <thead>
                    <tr>
                      <th>Room</th>
                      <th>Time</th>
                      <th>Attendees</th>
                      <th>Booked By</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((b) => {
                      const st = STATUS[b.status] || { label: b.status || "-", cls: "" };
                      const isSelected = String(b.roomId) === String(selectedRoomId || "");
                      return (
                        <tr
                          key={b.id}
                          className={[isSelected && "cfr-day-selected", b.clash && "cfr-day-clash"]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <td className="text-nowrap fw-semibold">
                            {b.room || "-"}
                            {b.location && <span className="cfr-day-loc">{b.location}</span>}
                          </td>
                          <td className="text-nowrap">
                            {b.start} – {b.end}
                            {b.clash && (
                              <span className="cfr-day-tag" title="Overlaps the requested time">
                                Clash
                              </span>
                            )}
                          </td>
                          <td>{b.attendees || "-"}</td>
                          <td>{b.bookByName ? `${b.bookByName} (${b.bookByEmp})` : b.bookByEmp || "-"}</td>
                          <td>
                            <span className={`cfr-status ${st.cls}`}>{st.label}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {freeRooms.length > 0 && (
              <div className="mt-2">
                <div className="cfr-label mb-1">Free all day (click to select)</div>
                <div className="cfr-chips">
                  {freeRooms.map((r) => (
                    <button
                      key={r.ID}
                      type="button"
                      className={`cfr-chip cfr-free-chip${String(r.ID) === String(selectedRoomId || "") ? " is-active" : ""}`}
                      onClick={() => onPickRoom?.(r.ID)}
                    >
                      {r.ROOM_LABEL}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ConferenceDayBookings;
