import DayAttendanceModal from "./DayAttendanceModal";
import LeaveModal from "./LeaveModal";
import RegularizeModal from "./RegularizeModal";
import TourModal from "./TourModal";

/*
 * Opens the "Apply For" popup of an attendance grid row.
 *   popup   { kind: "attd" | "regl" | "leave" | "tour", row: {emp, name, ...day row}, date }
 *   screen  "day" | "emp" | "fieldleave" (the server checks the user's access for it)
 *   shifts  shift options (Attendance popup only)
 */
const AttendancePopup = ({ popup, screen, shifts, onClose, onSaved }) => {
  if (!popup) return null;
  const { kind, row, date } = popup;
  if (kind === "attd") {
    return <DayAttendanceModal screen={screen} row={row} date={date} shifts={shifts || []} onClose={onClose} onSaved={onSaved} />;
  }
  const props = { screen, emp: { code: row.emp, name: row.name }, date, onClose, onSaved };
  if (kind === "leave") return <LeaveModal {...props} />;
  if (kind === "regl") return <RegularizeModal {...props} />;
  if (kind === "tour") return <TourModal {...props} />;
  return null;
};

export default AttendancePopup;
