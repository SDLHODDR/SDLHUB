import { useEffect, useState } from "react";
import SDLTimeSelect from "../../../../shared/components/form/SDLTimeSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  deleteAttendanceRegularize,
  getAttendancePopup,
  saveAttendanceRegularize,
} from "../../services/eppAttendanceService";
import EppModal from "../../components/common/EppModal";
import { DateField, FieldError, FieldLabel, SelectField } from "./AttendanceFields";
import { fieldErrors, showDate, showDay } from "./attendanceUtils";

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/*
 * "Regularize" popup of the attendance grids (old emp_attd_regularize.php): marks the
 * employee present (half / full day) for one or more days, e.g. outdoor duty or a missed
 * punch. A regularized day shows what was entered and can only be deleted. The employee's
 * gate-pass remark of the day fills the description. Overtime employees (OT flag O) on
 * outdoor duty (type O) also get the total time as work / OT hours.
 *   screen  "day" | "emp" | "fieldleave"
 *   emp     { code, name }
 */
const RegularizeModal = ({ screen, emp, date, onClose, onSaved }) => {
  const [info, setInfo] = useState(null);
  const [values, setValues] = useState({ regType: "", fr: date, to: date, attdType: "F", totTime: "", remarks: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let active = true;
    getAttendancePopup(screen, "regl", emp.code, date)
      .then((res) => {
        const data = ok(res, "Unable to load the regularization.");
        if (!active) return;
        setInfo(data);
        if (data.gpass?.remarks) setValues((prev) => ({ ...prev, remarks: data.gpass.remarks.slice(0, 100) }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load regularization", fallback: "Unable to load the regularization." });
        setInfo({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [screen, emp.code, date]);

  const setField = (name, value) => {
    const next = { ...values, [name]: value };
    if ((name === "fr" || name === "to") && next.fr && next.to && next.fr !== next.to && next.attdType === "H") next.attdType = "F";
    setValues(next);
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const regl = info?.regl;
  const showTime = info?.otFlag === "O" && values.regType === "O";

  const handleSave = async () => {
    if (busy || regl) return;
    const next = {};
    if (!values.regType) next.regType = "Please select the type.";
    if (!values.fr) next.fr = "Please select the from date.";
    if (!values.to) next.to = "Please select the to date.";
    else if (values.fr && values.to < values.fr) next.to = "To date can't be before the from date.";
    if (!values.attdType) next.attdType = "Please select the day.";
    else if (values.attdType === "H" && values.fr && values.to && values.fr !== values.to) next.attdType = "More than one day: half day isn't possible.";
    if (!values.remarks.trim()) next.remarks = "Please enter the description.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid();
      return;
    }
    setBusy("save");
    try {
      const res = await saveAttendanceRegularize({
        screen,
        emp: emp.code,
        date,
        ...values,
        totTime: showTime ? values.totTime : "",
        remarks: values.remarks.trim(),
      });
      ok(res, "Unable to save the regularization.");
      notifySuccess(res.message);
      onSaved();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid();
      } else handleError(error, { context: "Save regularization", fallback: "Unable to save the regularization." });
      setBusy("");
    }
  };

  const handleDelete = async () => {
    if (busy || !regl) return;
    const yes = await confirmAction(
      `Delete ${emp.code}'s regularization of ${showDate(regl.fr)}?`,
      "The regularization is deleted with the attendance it made (punches are kept) and the outdoor-duty gate pass is cancelled. This can't be undone.",
    );
    if (!yes) return;
    setBusy("delete");
    try {
      const res = await deleteAttendanceRegularize(screen, emp.code, regl.fr, regl.to || regl.fr);
      ok(res, "Unable to delete the regularization.");
      notifySuccess(res.message);
      onSaved();
    } catch (error) {
      handleError(error, { context: "Delete regularization", fallback: "Unable to delete the regularization." });
      setBusy("");
    }
  };

  const locked = Boolean(busy) || !info || info.failed;
  const label = (list, v) => list?.find((o) => o.value === v)?.label || v || "-";

  return (
    <EppModal
      title="Regularize"
      subtitle={`${emp.code} - ${emp.name} · ${showDay(date)}`}
      busy={Boolean(busy)}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          {regl && (
            <button type="button" className="btn btn-outline-danger me-auto" onClick={handleDelete} disabled={locked}>
              {busy === "delete" ? "Deleting..." : "Delete Regularization"}
            </button>
          )}
          {!regl && !info?.failed && <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} />}
          <CancelButton onClick={onClose} disabled={Boolean(busy)} />
        </>
      }
    >
      {!info || info.failed ? (
        <div className="text-center text-muted py-4">{info ? "Unable to load. Close and try again." : "Loading..."}</div>
      ) : regl ? (
        <div className="epp-att-view">
          <div className="row g-2">
            <div className="col-6">
              <small className="text-muted d-block">Type</small>
              {label(info.regTypes, regl.regType)}
            </div>
            <div className="col-6">
              <small className="text-muted d-block">Day</small>
              {label(info.dayTypes, regl.attdType)}
            </div>
            <div className="col-12">
              <small className="text-muted d-block">Description</small>
              {regl.remarks || "-"}
            </div>
          </div>
          <div className="epp-att-note mt-2 mb-0">This day is already regularized. To change it, delete it and enter it again.</div>
        </div>
      ) : (
        <div className="row g-3">
          {info.hasPunch && (
            <div className="col-12">
              <div className="alert alert-info py-2 mb-0">The employee punched on this day.</div>
            </div>
          )}
          <div className="col-sm-6">
            <SelectField
              label="Type"
              required
              value={values.regType}
              options={info.regTypes}
              onChange={(v) => setField("regType", v)}
              error={errors.regType}
              disabled={locked}
            />
          </div>
          <div className="col-sm-6">
            <SelectField
              label="Day"
              required
              value={values.attdType}
              options={info.dayTypes}
              onChange={(v) => setField("attdType", v)}
              error={errors.attdType}
              disabled={locked}
            />
          </div>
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
          {showTime && (
            <div className="col-sm-6">
              <FieldLabel label="Total Time" />
              <div className={errors.totTime ? "is-invalid" : ""}>
                <SDLTimeSelect
                  name="totTime"
                  value={values.totTime}
                  onChange={(e) => setField("totTime", e.target.value)}
                  disabled={locked}
                  hasError={Boolean(errors.totTime)}
                />
              </div>
              <FieldError error={errors.totTime} />
            </div>
          )}
          <div className="col-12">
            <FieldLabel label="Description" required htmlFor="reglRemarks" />
            <textarea
              id="reglRemarks"
              rows={2}
              className={`form-control${errors.remarks ? " is-invalid" : ""}`}
              value={values.remarks}
              maxLength={100}
              onChange={(e) => setField("remarks", e.target.value)}
              disabled={locked}
            />
            <FieldError error={errors.remarks} />
          </div>
        </div>
      )}
    </EppModal>
  );
};

export default RegularizeModal;
