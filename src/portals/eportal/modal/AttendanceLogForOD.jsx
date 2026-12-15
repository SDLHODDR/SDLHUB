import { useEffect, useState } from "react";
import { getAttendanceLog } from "../services/dashboardService";
import { handleError } from "../../../shared/services/errorHandler";
import "../assets/css/outdoorDutyPopup.css";

/* Office in / out punches of the request's employee on the outdoor duty date. */
const AttendanceLogForOD = ({ requestId }) => {
  const [records, setRecords] = useState(null); // null while loading
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getAttendanceLog(undefined, requestId)
      .then((response) => active && setRecords(response?.data?.records || []))
      .catch((err) => {
        if (!active) return;
        handleError(err, { context: "Load attendance for outdoor duty", notify: false });
        setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [requestId]);

  // Pair consecutive IN / OUT records
  const pairs = [];
  for (let i = 0; i < (records || []).length; i += 2) pairs.push([records[i], records[i + 1]]);

  return (
    <div className="la-panel">
      <h6>Office in / out on that day</h6>
      {failed ? (
        <p className="la-note mb-0">Unable to load the attendance.</p>
      ) : !records ? (
        <p className="la-note mb-0">Loading...</p>
      ) : !pairs.length ? (
        <p className="la-note mb-0">No punches recorded on this day.</p>
      ) : (
        <div className="od-punches">
          {pairs.map(([inRecord, outRecord], index) => (
            <div key={index} className="od-punch">
              <div><span>In</span>{inRecord?.time || "-"}</div>
              <div><span>Out</span>{outRecord?.time || "-"}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AttendanceLogForOD;
