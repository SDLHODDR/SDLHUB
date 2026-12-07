import { useEffect, useState } from "react";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { deleteAttendanceTour, getAttendancePopup, saveAttendanceTour } from "../../services/eppAttendanceService";
import EppModal from "../../components/common/EppModal";
import { DateField, FieldError, FieldLabel } from "./AttendanceFields";
import { fieldErrors, showDate, showDay } from "./attendanceUtils";

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/*
 * "Tour" popup of the attendance grids (old emp_attd_regularize_tour.php): the employee is on
 * tour (present, full day) for the dates. A day on tour shows the tour and can only be deleted.
 * The employee's tour gate-pass remark of the day fills the remark.
 *   screen  "day" | "emp" | "fieldleave"
 *   emp     { code, name }
 */
const TourModal = ({ screen, emp, date, onClose, onSaved }) => {
  const [info, setInfo] = useState(null);
  const [values, setValues] = useState({ fr: date, to: date, remarks: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let active = true;
    getAttendancePopup(screen, "tour", emp.code, date)
      .then((res) => {
        const data = ok(res, "Unable to load the tour.");
        if (!active) return;
        setInfo(data);
        if (data.gpassRemarks) setValues((prev) => ({ ...prev, remarks: data.gpassRemarks.slice(0, 100) }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load tour", fallback: "Unable to load the tour." });
        setInfo({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [screen, emp.code, date]);

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const tour = info?.tour;

  const handleSave = async () => {
    if (busy || tour) return;
    const next = {};
    if (!values.fr) next.fr = "Please select the from date.";
    if (!values.to) next.to = "Please select the to date.";
    else if (values.fr && values.to < values.fr) next.to = "To date can't be before the from date.";
    if (!values.remarks.trim()) next.remarks = "Please enter the remark.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid();
      return;
    }
    setBusy("save");
    try {
      const res = await saveAttendanceTour({ screen, emp: emp.code, ...values, remarks: values.remarks.trim() });
      ok(res, "Unable to save the tour.");
      notifySuccess(res.message);
      onSaved();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid();
      } else handleError(error, { context: "Save tour", fallback: "Unable to save the tour." });
      setBusy("");
    }
  };

  const handleDelete = async () => {
    if (busy || !tour) return;
    const yes = await confirmAction(
      `Delete ${emp.code}'s tour of ${showDate(tour.fr)}?`,
      "The tour is deleted with its regularization and that day's attendance, and the tour gate pass is cancelled. This can't be undone.",
    );
    if (!yes) return;
    setBusy("delete");
    try {
      const res = await deleteAttendanceTour(screen, emp.code, date);
      ok(res, "Unable to delete the tour.");
      notifySuccess(res.message);
      onSaved();
    } catch (error) {
      handleError(error, { context: "Delete tour", fallback: "Unable to delete the tour." });
      setBusy("");
    }
  };

  const locked = Boolean(busy) || !info || info.failed;

  return (
    <EppModal
      title="Tour"
      subtitle={`${emp.code} - ${emp.name} · ${showDay(date)}`}
      busy={Boolean(busy)}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          {tour && (
            <button type="button" className="btn btn-outline-danger me-auto" onClick={handleDelete} disabled={locked}>
              {busy === "delete" ? "Deleting..." : "Delete Tour"}
            </button>
          )}
          {!tour && !info?.failed && <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} />}
          <CancelButton onClick={onClose} disabled={Boolean(busy)} />
        </>
      }
    >
      {!info || info.failed ? (
        <div className="text-center text-muted py-4">{info ? "Unable to load. Close and try again." : "Loading..."}</div>
      ) : tour ? (
        <div className="epp-att-view">
          <div className="row g-2">
            <div className="col-6">
              <small className="text-muted d-block">From</small>
              {showDate(tour.fr)}
            </div>
            <div className="col-6">
              <small className="text-muted d-block">To</small>
              {showDate(tour.to)}
            </div>
            <div className="col-12">
              <small className="text-muted d-block">Remark</small>
              {tour.remarks || "-"}
            </div>
          </div>
          <div className="epp-att-note mt-2 mb-0">The employee is on tour on this day. To change it, delete it and enter it again.</div>
        </div>
      ) : (
        <div className="row g-3">
          <div className="col-sm-6">
            <DateField label="From Date" required value={values.fr} onChange={(v) => setField("fr", v)} error={errors.fr} disabled={locked} />
          </div>
          <div className="col-sm-6">
            <DateField
              label="To Date"
              required
              value={values.to}
              onChange={(v) => setField("to", v)}
              error={errors.to}
              minDate={values.fr || undefined}
              disabled={locked}
            />
          </div>
          <div className="col-12">
            <FieldLabel label="Remark" required htmlFor="tourRemarks" />
            <textarea
              id="tourRemarks"
              rows={2}
              className={`form-control${errors.remarks ? " is-invalid" : ""}`}
              value={values.remarks}
              maxLength={100}
              onChange={(e) => setField("remarks", e.target.value)}
              disabled={locked}
            />
            <FieldError error={errors.remarks} />
          </div>
          <div className="col-12 epp-att-note mb-0">Each day becomes present (full day) with a tour regularization of 09:00 – 18:00.</div>
        </div>
      )}
    </EppModal>
  );
};

export default TourModal;
