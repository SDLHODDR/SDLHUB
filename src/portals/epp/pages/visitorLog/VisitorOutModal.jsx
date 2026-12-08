import { useRef, useState } from "react";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLTimeSelect from "../../../../shared/components/form/SDLTimeSelect";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import EppModal from "../../components/common/EppModal";
import { saveVisitorOut } from "../../services/eppVisitorLogService";
import { FieldError, FieldLabel } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { nowHHMM, show12 } from "./visitorLogUtils";

/*
 * "Visitor Out" (old Set Visitor Out Time popup): the visit's in and out time on its date.
 * The out time is filled with the current time for a visit of today that has none.
 * "Remove Out Time" (after a confirmation) marks the visitor as still in.
 * onSaved(data) gets the page data { date, rows, dates }.
 */
const VisitorOutModal = ({ visit, today, onClose, onSaved }) => {
  const now = nowHHMM();
  const [inTime, setInTime] = useState(visit.inTime);
  const [outTime, setOutTime] = useState(visit.outTime || (visit.date === today && now > visit.inTime ? now : ""));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const bodyRef = useRef(null);

  const send = async (payload) => {
    setBusy(true);
    try {
      const res = await saveVisitorOut({ id: visit.id, ...payload });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save the time."), { data: res });
      notifySuccess(res.message);
      onSaved(res.data);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(bodyRef.current);
      } else handleError(error, { context: "Visitor out", fallback: "Unable to save the time." });
      setBusy(false);
    }
  };

  const handleSave = () => {
    const next = {};
    if (!inTime) next.inTime = "Please select the in time.";
    if (inTime && outTime && outTime <= inTime) next.outTime = "Out time must be after the in time.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(bodyRef.current);
      return;
    }
    send({ inTime, outTime });
  };

  const handleRemove = async () => {
    const yes = await confirmAction(
      `Remove the out time of ${visit.visitorName}?`,
      `The out time ${show12(visit.outTime)} is cleared and the visitor is shown as still in.`,
    );
    if (yes) send({ clear: true });
  };

  return (
    <EppModal
      title="Visitor Out Time"
      subtitle={`${visit.visitorName} · ${showDate(visit.date)}`}
      busy={busy}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          {visit.outTime && (
            <button type="button" className="btn btn-outline-danger me-auto" onClick={handleRemove} disabled={busy}>
              Remove Out Time
            </button>
          )}
          <SaveButton type="submit" onClick={undefined} isSubmitting={busy}>
            Save Time
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <div className="row g-3" ref={bodyRef}>
        <div className="col-sm-6">
          <FieldLabel label="In Time" required />
          <div className={errors.inTime ? "is-invalid" : ""}>
            <SDLTimeSelect
              value={inTime}
              onChange={(e) => {
                setInTime(e.target.value);
                setErrors((p) => ({ ...p, inTime: "", outTime: "" }));
              }}
              hasError={Boolean(errors.inTime)}
              disabled={busy}
            />
          </div>
          <FieldError error={errors.inTime} />
        </div>
        <div className="col-sm-6">
          <FieldLabel label="Out Time" />
          <div className={errors.outTime ? "is-invalid" : ""}>
            <SDLTimeSelect
              value={outTime}
              onChange={(e) => {
                setOutTime(e.target.value);
                setErrors((p) => ({ ...p, outTime: "" }));
              }}
              hasError={Boolean(errors.outTime)}
              disabled={busy}
            />
          </div>
          <FieldError error={errors.outTime} />
        </div>
      </div>
    </EppModal>
  );
};

export default VisitorOutModal;
