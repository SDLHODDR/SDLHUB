import { useState } from "react";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLInput from "../../../../../shared/components/form/SDLInput";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { closeDevPortalQuestion } from "../../../services/eppDevPortalService";
import EppModal from "../../../components/common/EppModal";

/*
 * "Close Task" popup (as before): the closing date (the point's date .. today) and a
 * description, which goes into the log. onSaved(point).
 */
const DevCloseModal = ({ point, onClose, onSaved }) => {
  const [date, setDate] = useState(() => new Date());
  const [remarks, setRemarks] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    const next = {
      date: date ? "" : "Please select the date.",
      remarks: remarks.trim() ? "" : "Please enter the description.",
    };
    setErrors(next);
    if (next.date || next.remarks) return;

    setSaving(true);
    try {
      const res = await closeDevPortalQuestion({ id: point.id, date: toISODate(date), remarks });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to close."), { data: res });
      notifySuccess(res.message || "Point closed.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Close development point", fallback: "Unable to close the point." });
      setSaving(false);
    }
  };

  return (
    <EppModal
      title="Close Task"
      subtitle={`#${point.id}`}
      busy={saving}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          <button type="submit" className="btn btn-danger" disabled={saving}>
            {saving ? "Processing..." : "Close Task"}
          </button>
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <div className="mb-3">
        <label className="form-label">
          Date<span className="text-danger ms-1">*</span>
        </label>
        <SDLCalendar
          value={date}
          onChange={(value) => {
            setDate(value);
            setErrors((prev) => ({ ...prev, date: "" }));
          }}
          minDate={isoToDate(point.dateIso) || undefined}
          maxDate={new Date()}
          allowAllDates
          showHolidays={false}
          disabled={saving}
          inputClassName={errors.date ? "is-invalid" : ""}
        />
        {errors.date && <div className="invalid-feedback d-block">{errors.date}</div>}
      </div>
      <SDLInput
        id="epp-dev-close-remarks"
        label="Description"
        required
        value={remarks}
        maxLength={100}
        onChange={(event) => {
          setRemarks(event.target.value);
          setErrors((prev) => ({ ...prev, remarks: "" }));
        }}
        error={errors.remarks}
        disabled={saving}
        autoComplete="off"
      />
    </EppModal>
  );
};

export default DevCloseModal;
