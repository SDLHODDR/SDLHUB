import { useEffect, useState } from "react";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { isoToDate } from "../../../../shared/utils/formatUtils";
import { deleteAttendanceLeave, getAttendancePopup, saveAttendanceLeave } from "../../services/eppAttendanceService";
import EppModal from "../../components/common/EppModal";
import { DateField, FieldError, FieldLabel, SelectField } from "./AttendanceFields";
import { fieldErrors, showDate, showDay } from "./attendanceUtils";

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/** Days from fr to to (both counted), less half a day for a half day. */
const countDays = (fr, to, dayType) => {
  const a = isoToDate(fr);
  const b = isoToDate(to);
  if (!a || !b || b < a) return "";
  const n = Math.round((b - a) / 86400000) + 1;
  return String(dayType === "H" ? n - 0.5 : n);
};

const STATUS = { N: "Approved (waiting to be authorized)", A: "Authorized" };

/*
 * "Leave" popup of the attendance grids (old emp_attd_leave.php): the employee's leave starting
 * on the day, or a new one. Approved (N) leave is authorized by Save (the code may be changed);
 * its Upto Date may be moved on, so the approved leave of the following days is authorized in
 * the same Save, as on the old page. Authorized leave can only be deleted. Shows the code's balance on the date.
 *   screen  "day" | "emp" | "fieldleave" (decides the access check on the server)
 *   emp     { code, name }
 */
const LeaveModal = ({ screen, emp, date, onClose, onSaved }) => {
  const [info, setInfo] = useState(null); // popup data
  const [values, setValues] = useState({ lveCode: "", fr: date, to: date, dayType: "F", remarks: "" });
  const [balance, setBalance] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let active = true;
    getAttendancePopup(screen, "leave", emp.code, date)
      .then((res) => {
        const data = ok(res, "Unable to load the leave.");
        if (!active) return;
        setInfo(data);
        setBalance(data.balance);
        if (data.leave) {
          const l = data.leave;
          setValues({ lveCode: l.code, fr: l.fr, to: l.to || l.fr, dayType: l.dayType || "F", remarks: l.remarks });
        }
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load leave", fallback: "Unable to load the leave." });
        setInfo({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [screen, emp.code, date]);

  const loadBalance = async (code, on) => {
    setBalance(null);
    if (!code || !on) return;
    try {
      setBalance(ok(await getAttendancePopup(screen, "balance", emp.code, on, code), "Unable to load the balance.").balance);
    } catch (error) {
      handleError(error, { context: "Load balance", fallback: "Unable to load the balance." });
    }
  };

  // The description's size comes from the database (BCS_EMP_LEAVES.REMARKS): the message shows as soon as it's over.
  const remarksMax = info?.remarksMax || 60;
  const remarksError = (v) => (v.trim().length > remarksMax ? `Description can be at most ${remarksMax} characters (now ${v.trim().length}).` : "");

  const setField = (name, value) => {
    const next = { ...values, [name]: value };
    if ((name === "fr" || name === "to") && next.fr && next.to && next.fr !== next.to) next.dayType = "F";
    setValues(next);
    setErrors((prev) => ({ ...prev, [name]: name === "remarks" ? remarksError(value) : "", ...(name === "fr" || name === "to" ? { dayType: "" } : {}) }));
    if (name === "lveCode" || (name === "fr" && next.lveCode)) loadBalance(next.lveCode, next.fr);
  };

  const leave = info?.leave;
  const authorized = leave?.status === "A";
  const days = countDays(values.fr, values.to, values.dayType);
  // Approved leave the Save authorizes: what lies in the chosen From - Upto range (one row per date).
  // A one-date save takes the Day field (Full / Half day) for that date's leave.
  const pendingIn = (info?.pending || []).filter((p) => p.to >= values.fr && p.fr <= (values.to || values.fr));
  const pendingDays = String(
    values.fr === (values.to || values.fr) && pendingIn.length === 1 && pendingIn[0].fr === pendingIn[0].to
      ? days
      : pendingIn.reduce((n, p) => n + Number(p.days || 1), 0)
  );

  const handleSave = async () => {
    if (busy || authorized) return;
    const next = {};
    if (!values.lveCode) next.lveCode = "Please select the leave code.";
    if (!values.fr) next.fr = "Please select the from date.";
    if (!values.to) next.to = "Please select the upto date.";
    else if (values.fr && values.to < values.fr) next.to = "Upto date can't be before the from date.";
    if (values.dayType === "H" && values.fr && values.to && values.fr !== values.to) next.dayType = "Half day is for a single date only.";
    if (!values.remarks.trim()) next.remarks = "Please enter the description.";
    else if (remarksError(values.remarks)) next.remarks = remarksError(values.remarks);
    if (!next.lveCode && !leave && balance && !balance.system && days) {
      const n = Number(days);
      if (n > Number(balance.net)) next.lveCode = `Not enough balance: ${balance.net} day(s) left, ${days} asked.`;
      else if (Number(balance.min) && n < Number(balance.min)) next.lveCode = `At least ${balance.min} day(s) of this leave can be taken.`;
      else if (Number(balance.max) && n > Number(balance.max)) next.lveCode = `At most ${balance.max} day(s) of this leave can be taken at a time.`;
    }
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid();
      return;
    }
    setBusy("save");
    try {
      const res = await saveAttendanceLeave({ screen, emp: emp.code, ...values, remarks: values.remarks.trim() });
      ok(res, "Unable to save the leave.");
      notifySuccess(res.message);
      onSaved();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid();
      } else handleError(error, { context: "Save leave", fallback: "Unable to save the leave." });
      setBusy("");
    }
  };

  const handleDelete = async () => {
    if (busy || !leave) return;
    const span = leave.to && leave.to !== leave.fr ? `${showDate(leave.fr)} to ${showDate(leave.to)}` : showDate(leave.fr);
    const yes = await confirmAction(
      `Delete ${emp.code}'s leave of ${span}?`,
      "The days go back to the leave balance and the employee's leave request is cancelled. This can't be undone.",
    );
    if (!yes) return;
    setBusy("delete");
    try {
      const res = await deleteAttendanceLeave(screen, emp.code, leave.fr, leave.to || leave.fr);
      ok(res, "Unable to delete the leave.");
      notifySuccess(res.message);
      onSaved();
    } catch (error) {
      handleError(error, { context: "Delete leave", fallback: "Unable to delete the leave." });
      setBusy("");
    }
  };

  const locked = Boolean(busy) || !info || info.failed;
  return (
    <EppModal
      title="Leave"
      subtitle={`${emp.code} - ${emp.name} · ${showDay(date)}`}
      size="lg"
      busy={Boolean(busy)}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          {leave && (
            <button type="button" className="btn btn-outline-danger me-auto" onClick={handleDelete} disabled={locked}>
              {busy === "delete" ? "Deleting..." : "Delete Leave"}
            </button>
          )}
          {!authorized && !info?.failed && <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} isEditing={Boolean(leave)} />}
          <CancelButton onClick={onClose} disabled={Boolean(busy)} />
        </>
      }
    >
      {!info || info.failed ? (
        <div className="text-center text-muted py-4">{info ? "Unable to load the leave. Close and try again." : "Loading..."}</div>
      ) : (
        <div className="row g-3">
          {leave && (
            <div className="col-12">
              <div className={`alert ${authorized ? "alert-success" : "alert-warning"} py-2 mb-0`}>
                {authorized ? (
                  <>
                    {STATUS.A}: {leave.code}, {leave.days} day(s). To change it, delete it and enter it again.
                  </>
                ) : (
                  <>
                    {STATUS[leave.status] || leave.status}: {leave.code}. Save authorizes {pendingDays} day(s) of
                    approved leave from {showDate(values.fr)} to {showDate(values.to || values.fr)}.
                    {Number(pendingDays) < Number(days) && " Days without approved leave are not added."}
                  </>
                )}
              </div>
            </div>
          )}
          <div className="col-md-6">
            <SelectField
              label="Leave Code"
              required
              value={values.lveCode}
              options={info.codes}
              onChange={(v) => setField("lveCode", v)}
              error={errors.lveCode}
              disabled={locked || authorized}
            />
          </div>
          <div className="col-md-6">
            <FieldLabel label="Balance" />
            <div className="epp-att-bal">
              <div>
                <small>Balance</small>
                <b>{balance && values.lveCode ? balance.balance : "-"}</b>
              </div>
              <div>
                <small>Not authorized</small>
                <b>{balance && values.lveCode ? balance.unapproved : "-"}</b>
              </div>
              <div>
                <small>Net</small>
                <b>{balance && values.lveCode ? balance.net : "-"}</b>
              </div>
            </div>
          </div>
          <div className="col-md-4">
            <DateField label="From Date" required value={values.fr} onChange={(v) => setField("fr", v)} error={errors.fr} disabled={locked || Boolean(leave)} />
          </div>
          <div className="col-md-4">
            <DateField
              label="Upto Date"
              required
              value={values.to}
              onChange={(v) => setField("to", v)}
              error={errors.to}
              minDate={values.fr || undefined}
              disabled={locked || authorized}
            />
          </div>
          <div className="col-md-2">
            <SelectField
              label="Day"
              required
              value={values.dayType}
              options={info.dayTypes}
              onChange={(v) => setField("dayType", v || "F")}
              error={errors.dayType}
              disabled={locked || authorized || (values.fr && values.to && values.fr !== values.to)}
            />
          </div>
          <div className="col-md-2">
            <FieldLabel label="No. of Days" htmlFor="lveDays" />
            <input id="lveDays" className="form-control text-end" value={leave && values.to === (leave.to || leave.fr) && values.dayType === (leave.dayType || "F") ? leave.days : days} readOnly />
          </div>
          <div className="col-12">
            <FieldLabel label="Description" required htmlFor="lveRemarks" />
            <input
              id="lveRemarks"
              className={`form-control${errors.remarks ? " is-invalid" : ""}`}
              value={values.remarks}
              onChange={(e) => setField("remarks", e.target.value)}
              disabled={locked || authorized}
            />
            <FieldError error={errors.remarks} />
          </div>
        </div>
      )}
    </EppModal>
  );
};

export default LeaveModal;
