import { useState } from "react";
import SDLTimeSelect from "../../../../shared/components/form/SDLTimeSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { saveDailyAttendance } from "../../services/eppAttendanceService";
import EppModal from "../../components/common/EppModal";
import { FieldError, FieldLabel, SelectField } from "./AttendanceFields";
import { fieldErrors, showDay } from "./attendanceUtils";

/*
 * "Attendance" popup of Daily Attendance (old emp_attd_daily.php): an employee's in / out
 * time and shift for the day. The same in and out time deletes the day's attendance row (as
 * before). Also used by Employee Attendance (screen "emp"). onSaved() reloads the grid.
 */
const DayAttendanceModal = ({ screen = "day", row, date, shifts, onClose, onSaved }) => {
  const [values, setValues] = useState({
    inTime: (row.inTime || "").slice(0, 5),
    outTime: (row.outTime || "").slice(0, 5),
    shift: row.shift || row.workShift || "",
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    if (!values.inTime) next.inTime = "Please select the in time.";
    if (values.outTime && values.inTime && values.outTime < values.inTime) next.outTime = "Out time can't be before the in time.";
    if (!values.shift) next.shift = "Please select the shift.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    try {
      const res = await saveDailyAttendance({ screen, emp: row.emp, date, ...values });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message);
      onSaved();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid();
      } else handleError(error, { context: "Save attendance", fallback: "Unable to save." });
      setSaving(false);
    }
  };

  return (
    <EppModal
      title="Daily Attendance"
      subtitle={`${row.emp} - ${row.name} · ${showDay(date)}`}
      busy={saving}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <div className="row g-3">
        <div className="col-sm-6">
          <FieldLabel label="In Time" required />
          <div className={errors.inTime ? "is-invalid" : ""}>
            <SDLTimeSelect
              name="inTime"
              value={values.inTime}
              onChange={(e) => setField("inTime", e.target.value)}
              disabled={saving}
              hasError={Boolean(errors.inTime)}
            />
          </div>
          <FieldError error={errors.inTime} />
        </div>
        <div className="col-sm-6">
          <FieldLabel label="Out Time" />
          <div className={errors.outTime ? "is-invalid" : ""}>
            <SDLTimeSelect
              name="outTime"
              value={values.outTime}
              onChange={(e) => setField("outTime", e.target.value)}
              disabled={saving}
              hasError={Boolean(errors.outTime)}
            />
          </div>
          <FieldError error={errors.outTime} />
        </div>
        <div className="col-12">
          <SelectField
            label="Shift"
            required
            value={values.shift}
            options={shifts}
            onChange={(v) => setField("shift", v)}
            error={errors.shift}
            disabled={saving}
          />
        </div>
        <div className="col-12 epp-att-note">
          With an out time the day is worked out again (work hours, present / half day). The same in and out time deletes the
          day&apos;s attendance.
        </div>
      </div>
    </EppModal>
  );
};

export default DayAttendanceModal;
