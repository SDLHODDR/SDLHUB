import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { getHolidays, updateHoliday } from "../../../services/eppHolidayService";
import EppModal from "../../../components/common/EppModal";
import { MONTHS, showIso } from "./holidayDates";

const TYPE_NAMES = { W: "Weekly Off", H: "Holiday", O: "Optional" };

/*
 * A holiday group's year (old holiday_cal_details.php): days down, months across. A holiday of
 * today or later can be clicked to change its description or delete it (as before).
 */
const HolidayYearModal = ({ group, startYear, readOnly, onClose }) => {
  const [year, setYear] = useState(startYear);
  const [data, setData] = useState(null); // { year, holidays }
  const [picked, setPicked] = useState(null); // holiday being changed
  const [descr, setDescr] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let active = true;
    getHolidays(group.value, year)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the holidays.");
        if (active) setData(res.data);
      })
      .catch((err) => {
        if (!active || err?.cancelled) return;
        handleError(err, { context: "Load holidays", fallback: "Unable to load the holidays." });
        setData({ year, holidays: [] });
      });
    return () => {
      active = false;
    };
  }, [group.value, year]);

  const loading = !data || data.year !== year;
  const byDate = Object.fromEntries((loading ? [] : data.holidays).map((h) => [h.date, h]));

  const pick = (holiday) => {
    setPicked(holiday);
    setDescr(holiday?.descr || "");
    setError("");
  };

  const run = async (action) => {
    if (!picked || busy) return;
    if (action === "edit" && !descr.trim()) {
      setError("Please enter the description.");
      return;
    }
    if (
      action === "delete" &&
      !(await confirmAction("Delete this holiday?", `${showIso(picked.date)} - ${picked.descr}`, {
        note: "It is deleted for this group only.",
        confirmButtonClass: "dreampos-btn-danger",
      }))
    )
      return;
    setBusy(action);
    try {
      const res = await updateHoliday(picked.id, action, descr);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      setData(res.data);
      pick(null);
    } catch (err) {
      if (err?.data?.errors?.DESCR) setError(err.data.errors.DESCR);
      else handleError(err, { context: "Change holiday", fallback: "Unable to save." });
    } finally {
      setBusy("");
    }
  };

  const changeYear = (step) => {
    pick(null);
    setYear((y) => y + step);
  };

  return (
    <EppModal title="Holiday List" subtitle={group.label} size="xl" busy={Boolean(busy)} onClose={onClose}>
      <div className="epp-hol-year-head">
        <button type="button" className="epp-hol-nav" onClick={() => changeYear(-1)} aria-label="Previous year">
          <i className="ti ti-chevron-left" />
        </button>
        <b>{year}</b>
        <button type="button" className="epp-hol-nav" onClick={() => changeYear(1)} aria-label="Next year">
          <i className="ti ti-chevron-right" />
        </button>
        <div className="epp-hol-legend">
          <i className="is-w" /> Weekly Off <i className="is-h" /> Holiday <i className="is-o" /> Optional
        </div>
      </div>

      {picked && !readOnly && (
        <form
          noValidate
          className="epp-hol-edit"
          onSubmit={(event) => {
            event.preventDefault();
            run("edit");
          }}
        >
          <div className="epp-hol-edit-date">
            <b>{showIso(picked.date)}</b> {TYPE_NAMES[picked.type] || picked.type}
          </div>
          <div className="epp-hol-edit-field">
            <input
              type="text"
              className={`form-control epp-ct-upper${error ? " is-invalid" : ""}`}
              value={descr}
              onChange={(event) => {
                setDescr(event.target.value);
                setError("");
              }}
              maxLength={50}
              aria-label="Description"
              autoFocus
            />
            {error && <div className="invalid-feedback d-block">{error}</div>}
          </div>
          <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "edit"} disabled={Boolean(busy)} />
          <button type="button" className="btn btn-danger" onClick={() => run("delete")} disabled={Boolean(busy)}>
            {busy === "delete" ? "Processing..." : "Delete"}
          </button>
          <CancelButton onClick={() => pick(null)} disabled={Boolean(busy)} />
        </form>
      )}

      {loading ? (
        <SDLPageLoader />
      ) : (
        <div className="epp-hol-year-wrap">
          <table className="epp-hol-year">
            <thead>
              <tr>
                <th>Day</th>
                {MONTHS.map((m) => (
                  <th key={m}>{m}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                <tr key={day}>
                  <th>{String(day).padStart(2, "0")}</th>
                  {MONTHS.map((m, month) => {
                    const valid = day <= new Date(year, month + 1, 0).getDate();
                    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                    const h = valid ? byDate[iso] : null;
                    if (!valid) return <td key={m} className="is-none" />;
                    if (!h) return <td key={m} />;
                    const canChange = h.editable && !readOnly;
                    return (
                      <td
                        key={m}
                        className={`is-${h.type.toLowerCase()}${canChange ? " is-click" : ""}${picked?.id === h.id ? " is-picked" : ""}`}
                        title={
                          canChange
                            ? "Click to change or delete"
                            : h.editable
                              ? h.descr
                              : "Past holidays can't be changed"
                        }
                        onClick={canChange ? () => pick(h) : undefined}
                      >
                        {h.descr}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && !data.holidays.length && <div className="text-center text-muted pt-3">No holidays in {year}.</div>}
    </EppModal>
  );
};

export default HolidayYearModal;
