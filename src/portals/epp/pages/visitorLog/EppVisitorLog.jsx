import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLTimeSelect from "../../../../shared/components/form/SDLTimeSelect";
import { notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import EppRecordBar from "../../components/common/EppRecordBar";
import EppPageHeader from "../../components/common/EppPageHeader";
import {
  getVisitorLog,
  saveVisitorLog,
} from "../../services/eppVisitorLogService";
import {
  DateField,
  FieldError,
  FieldLabel,
  SelectField,
} from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import VisitorOutModal from "./VisitorOutModal";
import { nowHHMM, show12 } from "./visitorLogUtils";
import "../../components/common/eppPickerLayout.css";
import "../attendance/eppAttendance.css";
import "./eppVisitorLog.css";

const TEXT_MAX = 100;
const blankForm = (date) => ({
  id: "",
  date,
  inTime: nowHHMM(),
  outTime: "",
  visitorName: "",
  compName: "",
  contactNo: "",
  meetTo: "",
  purpose: "",
});

const ok = (res, fallback) => {
  if (!res?.status)
    throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

const TextField = ({ label, required, value, onChange, error, disabled }) => (
  <>
    <FieldLabel label={label} required={required} />
    <input
      type="text"
      className={`form-control${error ? " is-invalid" : ""}`}
      value={value}
      maxLength={TEXT_MAX}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      autoComplete="off"
    />
    <FieldError error={error} />
  </>
);

const TimeField = ({ label, required, value, onChange, error, disabled }) => (
  <>
    <FieldLabel label={label} required={required} />
    <div className={error ? "is-invalid" : ""}>
      <SDLTimeSelect
        value={value}
        onChange={(e) => onChange(e.target.value)}
        hasError={Boolean(error)}
        disabled={disabled}
      />
    </div>
    <FieldError error={error} />
  </>
);

/*
 * EPP > Admin > Transaction > Visitor Log (old visitor_log.php). Enter a visit (date, in /
 * out time, visitor, company, contact, whom they meet, purpose) for the EPP site. As in HRMS:
 * the dropdown on the top right picks a visit (of the date shown) to change and the table
 * button shows the visits of a date (date picker + search); there Edit loads a visit into the
 * form and "Visitor Out" sets or removes the out time. Required fields have a red *, errors
 * show under the field.
 */
const EppVisitorLog = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { site, today, meetOptions } | { failed }
  const [list, setList] = useState(null); // { date, rows, dates }
  const [listLoading, setListLoading] = useState(false);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [outVisit, setOutVisit] = useState(null);
  const [search, setSearch] = useState("");
  const [showList, setShowList] = useState(false);
  const formRef = useRef(null);

  useEffect(() => {
    let active = true;
    getVisitorLog({ setup: true })
      .then((res) => {
        const data = ok(res, "Unable to load the visitor log.");
        if (!active) return;
        setSetup({
          site: data.site,
          today: data.today,
          meetOptions: data.meetOptions || [],
        });
        setList({ date: data.date, rows: data.rows, dates: data.dates });
        setForm(blankForm(data.today));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, {
          context: "Load visitor log",
          fallback: "Unable to load the visitor log.",
        });
        setSetup({ failed: true, meetOptions: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({
      ...prev,
      [name]: "",
      ...(name === "inTime" ? { outTime: "" } : {}),
    }));
  };

  const loadDate = async (date) => {
    setListLoading(true);
    try {
      const data = ok(
        await getVisitorLog({ date }),
        "Unable to load the visits.",
      );
      setList({ date: data.date, rows: data.rows, dates: data.dates });
    } catch (error) {
      handleError(error, {
        context: "Load visits",
        fallback: "Unable to load the visits.",
      });
    } finally {
      setListLoading(false);
    }
  };

  const resetForm = () => {
    setForm(blankForm(setup.today));
    setErrors({});
  };

  const editVisit = (v) => {
    setForm({
      id: v.id,
      date: v.date,
      inTime: v.inTime,
      outTime: v.outTime,
      visitorName: v.visitorName,
      compName: v.compName,
      contactNo: v.contactNo,
      meetTo: v.meetTo,
      purpose: v.purpose,
    });
    setErrors({});
    setShowList(false);
  };

  const handleSave = async () => {
    const next = {};
    if (!form.date) next.date = "Please select the date.";
    else if (form.date > setup.today)
      next.date = "The date can't be in the future.";
    if (!form.inTime) next.inTime = "Please select the in time.";
    if (form.inTime && form.outTime && form.outTime <= form.inTime)
      next.outTime = "Out time must be after the in time.";
    if (!form.visitorName.trim())
      next.visitorName = "Please enter the visitor name.";
    if (!form.contactNo.trim()) next.contactNo = "Please enter the contact.";
    if (!form.meetTo) next.meetTo = "Please select whom the visitor meets.";
    if (!form.purpose.trim()) next.purpose = "Please enter the purpose.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setSaving(true);
    try {
      const res = await saveVisitorLog(form);
      const data = ok(res, "Unable to save the visit.");
      setList({ date: data.date, rows: data.rows, dates: data.dates });
      notifySuccess(res.message);
      setForm(blankForm(data.date));
      setErrors({});
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else
        handleError(error, {
          context: "Save visit",
          fallback: "Unable to save the visit.",
        });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "Visitor Log";
  if (setup === null) return <SDLPageLoader />;

  // "To Meet": keep an old visit's person even if no longer in the list.
  const meetOptions =
    form?.meetTo && !setup.meetOptions.some((o) => o.value === form.meetTo)
      ? [{ value: form.meetTo, label: form.meetTo }, ...setup.meetOptions]
      : setup.meetOptions;

  const pickOptions = (list?.rows || []).map((r) => ({
    value: r.id,
    label: `${r.visitorName}${r.compName ? ` - ${r.compName}` : ""} (${show12(r.inTime)})`,
  }));

  const q = search.trim().toLowerCase();
  const shownRows = (list?.rows || []).filter(
    (r) =>
      !q ||
      [
        r.visitorName,
        r.compName,
        r.contactNo,
        r.purpose,
        r.meetName,
        r.meetTo,
      ].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
  );

  const columns = [
    {
      key: "no",
      header: "No",
      style: { width: 56 },
      className: "text-center",
      body: (_r, opt) => opt.rowIndex + 1,
    },
    {
      field: "meetName",
      header: "To Meet",
      sortable: true,
      body: (r) => (
        <span>
          {r.meetName || r.meetTo}
          {r.meetName && <span className="text-muted ms-1">({r.meetTo})</span>}
        </span>
      ),
    },
    {
      field: "visitorName",
      header: "Visitor Name",
      sortable: true,
      className: "fw-semibold",
    },
    { field: "compName", header: "Company Name", sortable: true },
    { field: "contactNo", header: "Contact No" },
    { field: "purpose", header: "Purpose" },
    {
      field: "inTime",
      header: "In Time",
      sortable: true,
      className: "text-nowrap",
      body: (r) => show12(r.inTime),
    },
    {
      field: "outTime",
      header: "Out Time",
      sortable: true,
      className: "text-nowrap",
      body: (r) =>
        r.outTime ? show12(r.outTime) : <span className="epp-vl-in">In</span>,
    },
    {
      field: "totalTime",
      header: "Total Time",
      className: "text-nowrap",
      body: (r) => r.totalTime || <span className="text-muted">—</span>,
    },
    {
      key: "act",
      header: "",
      className: "text-nowrap epp-vl-act",
      body: (r) => (
        <div className="d-flex gap-2 justify-content-center">
          <EditButton
            onClick={() => editVisit(r)}
            ariaLabel={`Edit the visit of ${r.visitorName}`}
          />
          <EditButton
            onClick={() => setOutVisit(r)}
            ariaLabel="Visitor Out"
            iconClassName="ti ti-logout"
          />
        </div>
      ),
    },
  ];

  const disabled = saving || setup.failed;

  return (
    <>
      <EppPageHeader title={pageTitle}>
        <EppRecordBar
          part="right"
          showList={showList}
          onToggle={() => setShowList((v) => !v)}
          options={pickOptions}
          value={form?.id || ""}
          onPick={(id) => {
            const v = (list?.rows || []).find((x) => x.id === id);
            if (v) editVisit(v);
            else resetForm();
          }}
          placeholder={
            list ? `Visits of ${showDate(list.date)}` : "Select visit to edit"
          }
          search={search}
          onSearch={setSearch}
          searchPlaceholder="Search visitors..."
          disabled={setup.failed}
        />
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          <EppRecordBar
            part="left"
            showList={showList}
            onToggle={() => setShowList((v) => !v)}
            options={pickOptions}
            value={form?.id || ""}
            onPick={(id) => {
              const v = (list?.rows || []).find((x) => x.id === id);
              if (v) editVisit(v);
              else resetForm();
            }}
            placeholder={
              list ? `Visits of ${showDate(list.date)}` : "Select visit to edit"
            }
            search={search}
            onSearch={setSearch}
            searchPlaceholder="Search visitors..."
            disabled={setup.failed}
          >
            <div className="epp-rbar-field" title="Show the visits of a date">
              <DateField
                label="Date"
                value={list?.date || ""}
                maxDate={setup.today}
                onChange={(v) => v && loadDate(v)}
                disabled={listLoading}
              />
            </div>
          </EppRecordBar>

          {!showList && form && (
            <form
              ref={formRef}
              className="epp-vl-form"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
            >
              {form.id && (
                <div className="epp-att-note mb-3">
                  Editing the visit of {form.visitorName || "the visitor"}.
                  Cancel to add a new visit.
                </div>
              )}
              <div className="row g-3">
                <div className="col-xl-3 col-md-6">
                  <DateField
                    label="Date"
                    required
                    value={form.date}
                    maxDate={setup.today}
                    onChange={(v) => setField("date", v)}
                    error={errors.date}
                    disabled={disabled}
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <TimeField
                    label="In Time"
                    required
                    value={form.inTime}
                    onChange={(v) => setField("inTime", v)}
                    error={errors.inTime}
                    disabled={disabled}
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <TimeField
                    label="Out Time"
                    value={form.outTime}
                    onChange={(v) => setField("outTime", v)}
                    error={errors.outTime}
                    disabled={disabled}
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <SelectField
                    label="To Meet"
                    required
                    value={form.meetTo}
                    options={meetOptions}
                    onChange={(v) => setField("meetTo", v)}
                    error={errors.meetTo}
                    disabled={disabled}
                    placeholder="Select employee"
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <TextField
                    label="Visitor Name"
                    required
                    value={form.visitorName}
                    onChange={(v) => setField("visitorName", v)}
                    error={errors.visitorName}
                    disabled={disabled}
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <TextField
                    label="Company Name"
                    value={form.compName}
                    onChange={(v) => setField("compName", v)}
                    error={errors.compName}
                    disabled={disabled}
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <TextField
                    label="Contact"
                    required
                    value={form.contactNo}
                    onChange={(v) => setField("contactNo", v)}
                    error={errors.contactNo}
                    disabled={disabled}
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <TextField
                    label="Purpose"
                    required
                    value={form.purpose}
                    onChange={(v) => setField("purpose", v)}
                    error={errors.purpose}
                    disabled={disabled}
                  />
                </div>
              </div>
              <div className="epp-vl-btns">
                <SaveButton
                  type="submit"
                  onClick={undefined}
                  isSubmitting={saving}
                  isEditing={Boolean(form.id)}
                  disabled={setup.failed}
                />
                <CancelButton onClick={resetForm} disabled={saving} />
              </div>
            </form>
          )}

          {showList && list && (
            <>
              <div className="epp-vl-list-title mb-2">
                Visits on <b>{showDate(list.date)}</b>
                <span className="epp-mst-count ms-2">{list.rows.length}</span>
                {list.rows.some((r) => !r.outTime) && (
                  <span className="text-muted ms-2">
                    {list.rows.filter((r) => !r.outTime).length} still in
                  </span>
                )}
                {q && (
                  <span className="text-muted ms-2">
                    · {shownRows.length} match the search
                  </span>
                )}
              </div>
              <SDLDataTable
                data={listLoading ? [] : shownRows}
                columns={columns}
                dataKey="id"
                loading={listLoading}
                rows={25}
                removableSort
                tableStyle={{ minWidth: "1000px" }}
                emptyMessage={
                  listLoading
                    ? "Loading..."
                    : list.rows.length
                      ? "No visitor matches the search."
                      : "No visitors on this date."
                }
              />
            </>
          )}
        </div>
      </div>

      {outVisit && (
        <VisitorOutModal
          visit={outVisit}
          today={setup.today}
          onClose={() => setOutVisit(null)}
          onSaved={(data) => {
            setOutVisit(null);
            setList({ date: data.date, rows: data.rows, dates: data.dates });
          }}
        />
      )}
    </>
  );
};

export default EppVisitorLog;
