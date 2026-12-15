import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { getHolidaySetup, saveHolidays } from "../../services/eppHolidayService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import VendorField from "../vendor/common/VendorField";
import HolidayMonth from "./holiday/HolidayMonth";
import HolidayYearModal from "./holiday/HolidayYearModal";
import { showIso } from "./holiday/holidayDates";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./holiday/eppHoliday.css";

const thisMonth = () => {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() };
};
const EMPTY = { HOL_TYPE: "W", DESCR: "" };

const matches = (group, query) => !query || group.label.toLowerCase().includes(query);

/*
 * EPP > Admin > Masters > Holiday Calendar (old holiday_cal.php, BCS_HOLIDAYS).
 *   top    left: tick days of the month (a weekday heading ticks all of them; ticks are kept
 *          when moving between months), the type and description; right: the groups. Save
 *          marks the days for every ticked group (a day a group already has is updated)
 *   below  Group Holidays: a group's View shows its year, where today's and later holidays
 *          can be renamed or deleted
 */
const EppHolidayCalendar = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [view, setView] = useState(thisMonth);
  const [days, setDays] = useState(() => new Set());
  const [values, setValues] = useState(EMPTY);
  const [groups, setGroups] = useState(() => new Set());
  const [groupSearch, setGroupSearch] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [yearOf, setYearOf] = useState(null); // group shown in the year popup

  useEffect(() => {
    let active = true;
    getHolidaySetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the holiday calendar.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load holiday calendar", fallback: "Unable to load the holiday calendar." });
        setSetup({ canEdit: false, groups: [], types: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const allGroups = useMemo(() => setup?.groups || [], [setup]);
  const shownGroups = useMemo(
    () => allGroups.filter((g) => matches(g, groupSearch.trim().toLowerCase())),
    [allGroups, groupSearch],
  );
  const listGroups = useMemo(
    () => allGroups.filter((g) => matches(g, listSearch.trim().toLowerCase())),
    [allGroups, listSearch],
  );

  const clearError = (name) => setErrors((prev) => ({ ...prev, [name]: "" }));
  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    clearError(name);
  };
  const setDaysAndClear = (next) => {
    setDays(next);
    clearError("dates");
  };
  const toggleGroup = (code, on) => {
    setGroups((prev) => {
      const next = new Set(prev);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });
    clearError("groups");
  };
  // The heading box: all the groups shown (by the search) on / off.
  const allShownOn = shownGroups.length > 0 && shownGroups.every((g) => groups.has(g.value));
  const toggleShown = (on) => {
    setGroups((prev) => {
      const next = new Set(prev);
      shownGroups.forEach((g) => (on ? next.add(g.value) : next.delete(g.value)));
      return next;
    });
    clearError("groups");
  };

  const reset = () => {
    setDays(new Set());
    setGroups(new Set());
    setValues(EMPTY);
    setErrors({});
    setGroupSearch("");
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    if (!values.HOL_TYPE) next.HOL_TYPE = "Please select the type.";
    if (!values.DESCR.trim()) next.DESCR = "Please enter the description.";
    if (!days.size) next.dates = "Please tick the days.";
    if (!groups.size) next.groups = "Please tick the holiday groups.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveHolidays({ groups: [...groups], dates: [...days].sort(), ...values });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      reset();
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save holidays", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "Holiday Calendar";
  if (setup === null) return <SDLPageLoader />;
  const readOnly = !setup.canEdit;
  const disabled = saving || readOnly || setup.failed;
  const picked = [...days].sort();

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Admin" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">Holiday Calendar</h5>
            <div className="epp-mst-actions">
              <EppChangeLogButton screen="holiday_cal" />
            </div>
          </div>

          {/* ---------- mark holidays: the days, type and description | the groups ---------- */}
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              handleSave();
            }}
          >
            <div className="row g-4">
              <div className="col-xl-6">
                <HolidayMonth
                  view={view}
                  onView={setView}
                  selected={days}
                  onChange={setDaysAndClear}
                  disabled={disabled}
                />
                <div className="epp-hol-picked">
                  {picked.length ? (
                    <>
                      <b>{picked.length}</b> day(s) ticked: {picked.slice(0, 8).map(showIso).join(", ")}
                      {picked.length > 8 && ` and ${picked.length - 8} more`}
                      {!disabled && (
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 ms-2"
                          onClick={() => setDaysAndClear(new Set())}
                        >
                          Clear
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="text-muted">Tick the days; a weekday heading ticks all of them in the month.</span>
                  )}
                </div>
                {errors.dates && <div className="invalid-feedback d-block mb-2">{errors.dates}</div>}

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <VendorField
                      type="select"
                      name="HOL_TYPE"
                      label="Type"
                      value={values.HOL_TYPE}
                      onChange={setField}
                      options={setup.types}
                      required
                      error={errors.HOL_TYPE}
                      disabled={disabled}
                      idPrefix="epp-hol"
                    />
                  </div>
                  <div className="col-md-6">
                    <VendorField
                      name="DESCR"
                      label="Description"
                      value={values.DESCR}
                      onChange={setField}
                      required
                      error={errors.DESCR}
                      disabled={disabled}
                      maxLength={50}
                      idPrefix="epp-hol"
                    />
                  </div>
                </div>
              </div>
              <div className="col-xl-6">
                <div className="epp-hol-groups-head">
                  <label className="epp-hol-check">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      checked={allShownOn}
                      onChange={(event) => toggleShown(event.target.checked)}
                      disabled={disabled || !shownGroups.length}
                    />
                    Groups
                  </label>
                  <b className="epp-mst-count">
                    {groups.size}/{allGroups.length}
                  </b>
                  <SDLSearch
                    value={groupSearch}
                    onChange={setGroupSearch}
                    placeholder="Find group..."
                    className="mb-0"
                  />
                </div>
                <div className={`epp-hol-groups${errors.groups ? " is-invalid" : ""}`}>
                  {shownGroups.map((g) => (
                    <label key={g.value} className={`epp-hol-check${groups.has(g.value) ? " is-on" : ""}`}>
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={groups.has(g.value)}
                        onChange={(event) => toggleGroup(g.value, event.target.checked)}
                        disabled={disabled}
                      />
                      {g.label}
                    </label>
                  ))}
                  {!shownGroups.length && <div className="text-muted p-2">No group matches.</div>}
                </div>
                {errors.groups && <div className="invalid-feedback d-block">{errors.groups}</div>}
              </div>
            </div>

            {!readOnly && (
              <div className="epp-vnd-form-actions">
                <SaveButton type="submit" onClick={undefined} isSubmitting={saving} disabled={setup.failed} />
                <CancelButton onClick={reset} disabled={saving} />
              </div>
            )}
          </form>

          {/* ---------- the groups' holidays (View) ---------- */}
          <div className="epp-hol-list mt-4">
            <div className="epp-hol-list-head">
              <b>Group Holidays</b>
              <span className="epp-mst-count">{allGroups.length}</span>
              <SDLSearch value={listSearch} onChange={setListSearch} placeholder="Find group..." className="mb-0" />
            </div>
            <div className="epp-hol-list-items">
              {listGroups.map((g) => (
                <button key={g.value} type="button" onClick={() => setYearOf(g)} title="View the group's holidays">
                  <i className="ti ti-eye" />
                  {g.label}
                </button>
              ))}
              {!listGroups.length && <div className="text-muted p-3">No group matches.</div>}
            </div>
          </div>
        </div>
      </div>

      {yearOf && (
        <HolidayYearModal group={yearOf} startYear={view.year} readOnly={readOnly} onClose={() => setYearOf(null)} />
      )}
    </>
  );
};

export default EppHolidayCalendar;
