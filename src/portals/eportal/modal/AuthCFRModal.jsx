import { useEffect, useState } from "react";

import SDLSelect from "../../../shared/components/form/SDLSelect";
import ConferenceDayBookings from "./ConferenceDayBookings";
import {
  authCBRData,
  getConferenceRoomAvailability,
  getConferenceRoomOptions,
  rejectCBRData,
} from "../services/conferenceService";

import { notifyError, notifySuccess } from "../../../shared/services/alertService";
import { handleError } from "../../../shared/services/errorHandler";

// EPT_USER_TASKS.REMARKS (see sql/eportal/2026-12-09_conference_remarks_sizes.sql)
const AUTH_REMARKS_MAX_BYTES = 500;

const getByteLength = (value) =>
  new TextEncoder().encode(value || "").length;

const isSelectedFacility = (value) =>
  value === "Y" || value === "1" || value === 1;

const createFormData = (booking = {}) => ({
  ID: booking.TRAN_CODE || booking.ID || "",

  TASK_ID:
    booking.TASKID ||
    booking.TASK_ID ||
    "",

  TASKID:
    booking.TASKID ||
    booking.TASK_ID ||
    "",

  TRAN_CODE:
    booking.TRAN_CODE ||
    booking.ID ||
    "",

  taskIdAuth:
    booking.taskIdAuth ||
    "",

  empName:
    booking.empName ||
    "",

  addedon:
    booking.addedon ||
    "",

  task:
    booking.task ||
    "",

  REMARKS:
    booking.reason ||
    booking.REMARKS ||
    "",

  bookByName:
    booking.bookByName ||
    booking.BOOK_BY_NAME ||
    "",

  book_by_name:
    booking.book_by_name ||
    booking.BOOK_BY_NAME ||
    "",

  date:
    booking.date ||
    booking.DT ||
    "",

  room:
    booking.room ||
    booking.ROOM_LABEL ||
    "",

  room_id:
    String(
      booking.room_id ||
      booking.ROOM_ID ||
      ""
    ),

  starttime:
    booking.starttime ||
    booking.STARTTIME ||
    "",

  endtime:
    booking.endtime ||
    booking.ENDTIME ||
    "",

  book_time:
    booking.book_time ||
    booking.BOOK_TIME ||
    "",

  noofattd:
    booking.noofattd ||
    booking.NOOF_ATTD ||
    "",

  room_facl1:
    booking.room_facl1 ||
    booking.ROOM_FACL1 ||
    "",

  room_facl2:
    booking.room_facl2 ||
    booking.ROOM_FACL2 ||
    "",

  room_facl3:
    booking.room_facl3 ||
    booking.ROOM_FACL3 ||
    "",

  divsn_id:
    booking.divsn_id ||
    booking.DIVSN_ID ||
    "",

  divsn_desc:
    booking.divsn_desc ||
    booking.DIVSN_DESC ||
    "",

  AUTH_REMARKS: "",
});

/* ==========================================================
   FORMAT TIME
========================================================== */

// Conference booking status codes, shown as words in the availability list.
const formatTime = (value) => {

  if (!value) {
    return "-";
  }

  /*
   * If already HH:MM
   */
  if (/^\d{1,2}:\d{2}/.test(String(value))) {
    return String(value).substring(0, 5);
  }

  /*
   * Try Date
   */
  const date = new Date(value);

  if (!Number.isNaN(date.getTime())) {

    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }

  return String(value);
};

/* ==========================================================
   NORMALIZE DATE
========================================================== */

const normalizeDateForApi = (value) => {

  if (!value) {
    return "";
  }

  const stringValue = String(value).trim();

  /*
   * Already DD-MM-YYYY
   */
  if (/^\d{2}-\d{2}-\d{4}$/.test(stringValue)) {
    return stringValue;
  }

  /*
   * YYYY-MM-DD
   */
  if (/^\d{4}-\d{2}-\d{2}$/.test(stringValue)) {

    const [year, month, day] = stringValue.split("-");

    return `${day}-${month}-${year}`;
  }

  /*
   * Oracle style:
   * 31-AUG-2026
   */

  const match = stringValue.match(
    /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/
  );

  if (match) {

    const months = {
      JAN: "01",
      FEB: "02",
      MAR: "03",
      APR: "04",
      MAY: "05",
      JUN: "06",
      JUL: "07",
      AUG: "08",
      SEP: "09",
      OCT: "10",
      NOV: "11",
      DEC: "12",
    };

    const day = match[1].padStart(2, "0");
    const month = months[match[2].toUpperCase()];
    const year = match[3];

    if (month) {
      return `${day}-${month}-${year}`;
    }
  }

  return stringValue;
};

const AuthCFRModal = ({
  formSettings = {},
  isOpen,
  onClose,
  onSuccess,
}) => {

  const [loading, setLoading] = useState(false);

  // The task can still be open for a booking that was cancelled, or already confirmed
  // in the old ePortal without a room.
  const bookingStatus = formSettings.taskEmployeeConfig?.booking_status || "";
  const isCancelled = ["X", "D"].includes(bookingStatus);
  const confirmedWithoutRoom = bookingStatus === "A" && !formSettings.taskEmployeeConfig?.room_id;

  const [formData, setFormData] = useState(() =>
    createFormData(
      formSettings.taskEmployeeConfig
    )
  );

  const [roomOptions, setRoomOptions] = useState([]);

  const [loadingRooms, setLoadingRooms] =
    useState(false);

  const [loadingAvailability, setLoadingAvailability] =
    useState(false);

  const [roomAvailability, setRoomAvailability] =
    useState([]);

  const [selectedRoom, setSelectedRoom] =
    useState(null);

  const [roomError, setRoomError] =
    useState("");

  /* ==========================================================
     RELOAD FORM WHEN MODAL OPENS
  ========================================================== */

  useEffect(() => {

    if (!isOpen) {
      return;
    }

    const booking =
      formSettings.taskEmployeeConfig || {};

    setFormData(createFormData(booking));

    setRoomAvailability([]);
    setRoomError("");
    setSelectedRoom(null);

  }, [
    isOpen,
    formSettings.taskEmployeeConfig,
  ]);

  /* ==========================================================
     LOAD ACTIVE ROOMS
  ========================================================== */

  useEffect(() => {

    if (!isOpen) {
      return;
    }

    const loadRoomOptions = async () => {

      try {

        setLoadingRooms(true);

        const response =
          await getConferenceRoomOptions();

        if (!response?.status) {

          notifyError(
            response?.message ||
            "Unable to load conference rooms."
          );

          return;
        }

        const rooms =
          Array.isArray(response?.room_options)
            ? response.room_options
            : [];

        /*
         * API already returns STATUS = A.
         *
         * Keep frontend safety check too.
         */

        const activeRooms =
          rooms.filter(
            (room) =>
              String(room.STATUS).toUpperCase() === "A"
          );

        setRoomOptions(activeRooms);

      } catch (error) {

        console.error(
          "Unable to load conference room options:",
          error
        );

        notifyError(
          "Unable to load room list."
        );

      } finally {

        setLoadingRooms(false);
      }
    };

    loadRoomOptions();

  }, [isOpen]);

  /* ==========================================================
     FIND CURRENT ROOM
  ========================================================== */

  useEffect(() => {

    if (!formData.room_id || !roomOptions.length) {
      setSelectedRoom(null);
      return;
    }

    const room =
      roomOptions.find(
        (item) =>
          String(item.ID) ===
          String(formData.room_id)
      );

    setSelectedRoom(room || null);

  }, [
    formData.room_id,
    roomOptions,
  ]);

  /* ==========================================================
     LOAD AVAILABILITY
  ========================================================== */

  const loadRoomAvailability = async (
    roomId
  ) => {

    if (!roomId) {
      setRoomAvailability([]);
      return;
    }

    const bookingDate =
      normalizeDateForApi(formData.date);

    if (!bookingDate) {
      setRoomAvailability([]);
      return;
    }

    try {

      setLoadingAvailability(true);

      setRoomError("");

      const response =
        await getConferenceRoomAvailability({
          roomId,
          date: bookingDate,
          transactionId:
            formData.ID ||
            formData.TRAN_CODE ||
            "",
        });

      if (!response?.status) {

        setRoomAvailability([]);

        setRoomError(
          response?.message ||
          "Unable to check room availability."
        );

        return;
      }

      const bookings =
        Array.isArray(response?.bookings)
          ? response.bookings
          : [];

      setRoomAvailability(bookings);

    } catch (error) {

      setRoomAvailability([]);

      // Shown inline under the room field, not as a popup
      handleError(error, {
        context: "Check room availability",
        fallback: "Unable to check room availability.",
        notify: false,
        onError: setRoomError,
      });

    } finally {

      setLoadingAvailability(false);
    }
  };

  /* ==========================================================
     ROOM CHANGE
  ========================================================== */

  const handleRoomChange = async (event) => {

    const roomId =
      event.target.value;

    const room =
      roomOptions.find(
        (item) =>
          String(item.ID) ===
          String(roomId)
      );

    setSelectedRoom(room || null);

    setRoomAvailability([]);

    setRoomError("");

    setFormData((previous) => ({
      ...previous,

      room_id: roomId,

      room:
        room?.ROOM_LABEL ||
        "",
    }));

    if (roomId) {

      await loadRoomAvailability(
        roomId
      );
    }
  };

  /* ==========================================================
     REMARKS
  ========================================================== */

  const handleRemarksChange = (event) => {

    let remarks =
      event.target.value;

    while (
      getByteLength(remarks) > AUTH_REMARKS_MAX_BYTES
    ) {
      remarks =
        remarks.slice(0, -1);
    }

    setFormData((previous) => ({
      ...previous,
      AUTH_REMARKS: remarks,
    }));
  };

  /* ==========================================================
     CAPACITY CHECK
  ========================================================== */

  const attendeeCount =
    Number.parseInt(
      formData.noofattd,
      10
    ) || 0;

  const roomCapacity =
    Number.parseInt(
      selectedRoom?.ROOM_CAPACITY,
      10
    ) || 0;

  const capacityExceeded =
    Boolean(
      selectedRoom &&
      attendeeCount > roomCapacity
    );


  /* ==========================================================
     OTHER BOOKINGS OF THE SELECTED ROOM THAT DAY
  ========================================================== */

  const toMinutes = (value) => {
    const match = /^(\d{1,2}):(\d{2})/.exec(formatTime(value));
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };

  // Same bookings as the day list: those that hold a room.
  const others = roomAvailability.filter((b) => ["A", "T", "N"].includes(b.STATUS));

  const reqFrom = toMinutes(formData.starttime);
  const reqTo = toMinutes(formData.endtime);

  const clashes = others.filter((b) => {
    const from = toMinutes(b.START_TIME);
    const to = toMinutes(b.END_TIME);
    return reqFrom !== null && reqTo !== null && from !== null && to !== null &&
      from < reqTo && to > reqFrom;
  });

  // A confirmed booking at the same time: the room cannot be given twice.
  // authConferenceRooms.php makes the final check.
  const roomTaken = clashes.some((b) => b.STATUS === "A");

  /* ==========================================================
     SUBMIT AUTHORIZATION
  ========================================================== */

  const submitAuthorization =
    async (flag) => {

      /*
       * Room is mandatory only for authorization.
       *
       * For Reject we don't need to select a room.
       */

      if (flag === "A") {

        if (!formData.room_id) {

          setRoomError(
            "Please select a Conference Room."
          );

          return;
        }

        // Over capacity is only a warning (shown under the room); the admin may still authorize.

        if (roomTaken) {

          setRoomError(
            "This room is already booked at the requested time. Please select another room."
          );

          return;
        }
      }

      try {

        setLoading(true);

        const request =
          flag === "A"
            ? authCBRData
            : rejectCBRData;

        const response =
          await request({
            ...formData,
            authForm: true,
            flag,
          });

        if (!response?.status) {

          // Room problem found by the server (taken, too small, inactive): shown under Room
          if (response?.field === "room") {
            setRoomError(response.message);
            return;
          }

          notifyError(
            response?.message ||
            "Unable to process conference booking."
          );

          return;
        }

        notifySuccess(
          isCancelled
            ? "Cancelled booking: task closed."
            : flag === "A"
              ? "Conference booking authorized."
              : "Conference booking rejected."
        );

        onSuccess?.();

        onClose?.();

      } catch (error) {

        console.error(
          "Conference booking authorization failed:",
          error
        );

        notifyError(
          "Unable to process conference booking."
        );

      } finally {

        setLoading(false);
      }
    };

  if (!isOpen) {
    return null;
  }

  return (
    <>
      <div
        className="modal fade show d-block"
        role="dialog"
        aria-modal="true"
      >

        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl">

          <div className="modal-content">

            {/* ==================================================
                HEADER
            ================================================== */}

            <div className="modal-header">

              {/* Booked By is not editable: shown next to the title */}
              <div className="d-flex align-items-center flex-wrap gap-2 me-3">
                <h5 className="modal-title fw-bold mb-0">
                  Conference Booking Authorization
                </h5>
                <span className="cfr-bookedby" title="Booked by">
                  <i className="ti ti-user me-1" aria-hidden="true" />
                  {formData.bookByName || formData.book_by_name || "-"}
                </span>
              </div>

              <button
                type="button"
                className="btn-close custom-btn-close p-0"
                onClick={onClose}
                disabled={loading}
                aria-label="Close"
              >
                <i className="ti ti-x" />
              </button>

            </div>

            {/* ==================================================
                BODY
            ================================================== */}

            <div className="modal-body">

              {isCancelled && (
                <div className="alert alert-danger py-2" role="status">
                  <strong>This booking was cancelled.</strong> No room is needed; close the task.
                </div>
              )}
              {confirmedWithoutRoom && (
                <div className="alert alert-warning py-2" role="status">
                  <strong>This booking is already confirmed, but has no room.</strong> Select a room and
                  authorize it, or reject it.
                </div>
              )}

              {/* ==================================================
                  REQUEST (read only): one compact strip instead of disabled inputs
              ================================================== */}

              {(() => {
                const minutes = Number.parseInt(formData.book_time, 10) || 0;
                const facilities = [
                  isSelectedFacility(formData.room_facl1) && "Tea / Coffee",
                  isSelectedFacility(formData.room_facl2) && "Breakfast",
                  isSelectedFacility(formData.room_facl3) && "Lunch",
                ].filter(Boolean);
                const start = formatTime(formData.starttime);
                const end = formatTime(formData.endtime);
                return (
                  <div className="cfr-hero mb-3">
                    {/* When: the key facts, large */}
                    <div className="cfr-hero-when">
                      <span className="cfr-hero-icon">
                        <i className="ti ti-calendar-time" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="cfr-hero-date">{formData.date || "-"}</div>
                        <div className="cfr-hero-time">
                          {start || "-"}{end ? ` – ${end}` : ""}
                          <span className="cfr-hero-dur">
                            {Math.floor(minutes / 60)} Hr {String(minutes % 60).padStart(2, "0")} Min
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Who / what */}
                    <div className="cfr-hero-facts">
                      <div className="cfr-hero-fact">
                        <i className="ti ti-users" aria-hidden="true" />
                        <div>
                          <span className="cfr-fact-label">Attendees</span>
                          <span className="cfr-fact-value">{formData.noofattd || "-"}</span>
                        </div>
                      </div>
                      <div className="cfr-hero-fact">
                        <i className="ti ti-building" aria-hidden="true" />
                        <div>
                          <span className="cfr-fact-label">Division</span>
                          <span className="cfr-fact-value">{formData.divsn_desc || formData.divsn_id || "-"}</span>
                        </div>
                      </div>
                      <div className="cfr-hero-fact">
                        <i className="ti ti-coffee" aria-hidden="true" />
                        <div>
                          <span className="cfr-fact-label">Facilities</span>
                          <span className="cfr-fact-value">
                            {facilities.length ? facilities.join(", ") : "None"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Why */}
                    <div className="cfr-hero-reason">
                      <i className="ti ti-message-2" aria-hidden="true" />
                      <div className="min-w-0">
                        <span className="cfr-fact-label">Reason</span>
                        <span className="cfr-fact-value">{formData.REMARKS || "-"}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Left: every room's bookings that day. Right: room choice, room details, remarks. */}
              <div className="row g-3">
              <div className="col-lg-7 cfr-left">

              {/* ==================================================
                  ALL ROOMS BOOKED ON THIS DATE (no need to pick each room)
              ================================================== */}

              <ConferenceDayBookings
                date={normalizeDateForApi(formData.date)}
                dateLabel={formData.date}
                transactionId={formData.ID || formData.TRAN_CODE || ""}
                rooms={roomOptions}
                selectedRoomId={formData.room_id}
                reqStart={formatTime(formData.starttime)}
                reqEnd={formatTime(formData.endtime)}
                onPickRoom={(id) => handleRoomChange({ target: { value: String(id) } })}
              />

              </div>
              <div className="col-lg-5">

              {/* ==================================================
                  ROOM
              ================================================== */}

              <div className="mb-3">

                <label
                  className="form-label"
                  htmlFor="conference-auth-room"
                >
                  Room
                  <span className="text-danger">
                    {" "}*
                  </span>
                </label>

                <SDLSelect
                  id="conference-auth-room"
                  className={`form-select ${
                    roomError
                      ? "is-invalid"
                      : ""
                  }`}
                  value={
                    formData.room_id || ""
                  }
                  onChange={handleRoomChange}
                  disabled={
                    loading ||
                    loadingRooms
                  }
                >

                  <option value="">
                    {loadingRooms
                      ? "Loading rooms..."
                      : "Select Room"}
                  </option>

                  {roomOptions.map(
                    (room) => (

                      <option
                        key={room.ID}
                        value={room.ID}
                      >
                        {room.ROOM_LABEL}
                      </option>

                    )
                  )}

                </SDLSelect>

                {roomError && (
                  <div className="invalid-feedback">
                    {roomError}
                  </div>
                )}

              </div>

              {/* ==================================================
                  SELECTED ROOM INFORMATION
              ================================================== */}

              {selectedRoom && (
                <div className="cfr-room-card mb-3">
                  {/* Room, floor, facilities and capacity on one row */}
                  <div className="cfr-room-head">
                    <div className="cfr-room-title">
                      <i className="ti ti-door me-1" aria-hidden="true" />
                      {selectedRoom.ROOM_LABEL}
                      {selectedRoom.ROOM_LOCATION && (
                        <span className="cfr-room-floor">
                          {selectedRoom.ROOM_LOCATION}
                        </span>
                      )}
                    </div>
                    <div className="cfr-chips">
                      {selectedRoom.FACILITIES?.length ? (
                        selectedRoom.FACILITIES.map((facility, index) => (
                          <span key={`${facility}-${index}`} className="cfr-chip">
                            {facility}
                          </span>
                        ))
                      ) : (
                        <span className="text-muted small">No facilities listed</span>
                      )}
                    </div>
                    <span
                      className={`cfr-cap-pill ms-auto ${capacityExceeded ? "is-over" : "is-ok"}`}
                      title={
                        capacityExceeded
                          ? `Over capacity: room holds ${roomCapacity}, booking is for ${attendeeCount} (warning only)`
                          : "Attendees / room capacity"
                      }
                    >
                      <i className="ti ti-users me-1" aria-hidden="true" />
                      {attendeeCount || 0} / {selectedRoom.ROOM_CAPACITY || "-"}
                      {capacityExceeded && <span className="ms-1">· over capacity</span>}
                    </span>
                  </div>

                  {/* Availability of the selected room: one verdict line. The bookings
                      themselves are in "Rooms booked on ..." above (highlighted there). */}
                  <div className="cfr-room-foot">
                    {(() => {
                      if (loadingAvailability) {
                        return (
                          <div className="text-muted small">
                            <span className="spinner-border spinner-border-sm me-1" role="status" />
                            Checking availability...
                          </div>
                        );
                      }
                      if (others.length === 0) {
                        return (
                          <div className="cfr-note is-ok">
                            <i className="ti ti-circle-check me-1" aria-hidden="true" />
                            <span>
                              <strong>Room is free</strong> on {formData.date || "this date"}.
                            </span>
                          </div>
                        );
                      }
                      if (clashes.length > 0) {
                        return (
                          <div className="cfr-note is-danger">
                            <i className="ti ti-alert-triangle me-1" aria-hidden="true" />
                            <span>
                              <strong>Time clash:</strong>{" "}
                              {clashes
                                .map((b) => `${formatTime(b.START_TIME)}–${formatTime(b.END_TIME)} booked by ${
                                  b.BOOK_BY_NAME ? `${b.BOOK_BY_NAME} (${b.BOOK_BY_EMP})` : b.BOOK_BY_EMP || "-"
                                }`)
                                .join("; ")}
                              . Choose another room or time.
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div className="cfr-note is-ok">
                          <i className="ti ti-circle-check me-1" aria-hidden="true" />
                          <span>
                            <strong>Free at the requested time</strong>
                            {formData.starttime ? ` (${formatTime(formData.starttime)}–${formatTime(formData.endtime)})` : ""}.{" "}
                            {others.length} other booking{others.length > 1 ? "s" : ""} in this room that day, highlighted above.
                          </span>
                        </div>
                      );
                    })()}
                    {capacityExceeded && (
                      <div className="cfr-note is-warn mt-2">
                        <i className="ti ti-users me-1" aria-hidden="true" />
                        <span>
                          <strong>Over capacity:</strong> {selectedRoom?.ROOM_LABEL || "This room"} holds {roomCapacity},
                          the booking is for {attendeeCount} attendees. You can still authorize it.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ==================================================
                  AUTH REMARKS
              ================================================== */}

              <div className="mb-3">

                <div className="d-flex align-items-end justify-content-between">
                  <label
                    className="form-label"
                    htmlFor="conference-auth-remarks"
                  >
                    Auth Remarks
                  </label>
                  <small className="text-muted mb-2">
                    {getByteLength(formData.AUTH_REMARKS)} / {AUTH_REMARKS_MAX_BYTES}
                  </small>
                </div>

                <textarea
                  id="conference-auth-remarks"
                  className="form-control cfr-remarks"
                  rows="2"
                  placeholder="Optional: a note for the employee (e.g. room changed)"
                  value={
                    formData.AUTH_REMARKS || ""
                  }
                  onChange={handleRemarksChange}
                  disabled={loading}
                />

              </div>

              </div>
              </div>

            </div>

            {/* ==================================================
                FOOTER
            ================================================== */}

            <div className="modal-footer">

              <div className="d-flex gap-2">

                {!isCancelled && (
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() =>
                    submitAuthorization("A")
                  }
                  disabled={
                    loading ||
                    loadingAvailability ||
                    roomTaken
                  }
                >

                  {loading ? (

                    <>
                      <span
                        className="spinner-border spinner-border-sm me-1"
                        role="status"
                      />

                      Processing...

                    </>

                  ) : (
                    "Authorize"
                  )}

                </button>
                )}

                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() =>
                    submitAuthorization("R")
                  }
                  disabled={loading}
                >
                  {isCancelled ? "Close Task" : "Reject"}
                </button>

              </div>

            </div>

          </div>

        </div>

      </div>

      <div className="modal-backdrop fade show" />

    </>
  );
};

export default AuthCFRModal;