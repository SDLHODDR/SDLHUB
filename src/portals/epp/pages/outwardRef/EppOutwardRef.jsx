import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import {
  confirmAction,
  notifySuccess,
  notifyWarning,
} from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import EppFilePicker from "../../components/common/EppFilePicker";
import EppRecordBar from "../../components/common/EppRecordBar";
import EppPageHeader from "../../components/common/EppPageHeader";
import {
  deleteOutwardRefDoc,
  getOutwardRefEmps,
  getOutwardRefList,
  getOutwardRefOptions,
  openOutwardRefDocument,
  saveOutwardRef,
} from "../../services/eppOutwardRefService";
import {
  DateField,
  FieldLabel,
  SelectField,
} from "../attendance/AttendanceFields";
import { addDays, fieldErrors, showDate } from "../attendance/attendanceUtils";
import { TextField } from "../outward/outwardFields";
import { ok, withValue } from "../outward/outwardUtils";
import "../../components/common/eppPickerLayout.css";
import "./eppOutwardRef.css";

const MAX = {
  to: 100,
  place: 100,
  subject: 500,
  remarks: 500,
  cancelRemark: 100,
};
const blankForm = (date) => ({
  id: "",
  date,
  docRef: "",
  dept: "",
  deptName: "",
  type: "",
  typeName: "",
  mode: "",
  fromEmp: "",
  fromName: "",
  to: "",
  place: "",
  subject: "",
  remarks: "",
  receiptNo: "",
  cancelled: false,
  cancel: false,
  cancelRemark: "",
  docs: [],
});
// A new reference's date: today when in the EPP year, else the year's last day.
const defaultDate = (o) =>
  o.today >= o.fyFrom && o.today <= o.fyTo ? o.today : o.fyTo;

/*
 * EPP > Admin > Transaction > Outward Reference (old outward_ref.php). Take a reference number
 * for a letter going out (date, department, type, mode, from, to, place, subject, remarks,
 * documents); the number is made as MMYY/SITE/DEPT/TYPE/<next number>. A saved one can be
 * changed or cancelled (with a remark). As in HRMS: the dropdown on the top right picks a
 * reference to change and the table button shows the list (a date range, searchable).
 * Required fields have a red *, errors show under the field.
 */
const EppOutwardRef = ({ entry }) => {
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState(null);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [emps, setEmps] = useState({ dept: "", list: [], loading: false });
  const [showList, setShowList] = useState(false);
  const [range, setRange] = useState({ from: "", to: "" });
  const [rangeErrors, setRangeErrors] = useState({});
  const [list, setList] = useState(null); // { from, to, rows }
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");
  const formRef = useRef(null);
  const barRef = useRef(null);
  const empSeq = useRef(0);

  const loadList = async (from, to) => {
    setListLoading(true);
    try {
      setList(
        ok(await getOutwardRefList(from, to), "Unable to load the references."),
      );
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setRangeErrors(fe);
        focusFirstInvalid(barRef.current);
      } else
        handleError(error, {
          context: "Outward references",
          fallback: "Unable to load the references.",
        });
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    getOutwardRefOptions()
      .then((res) => {
        const data = ok(res, "Unable to load the outward reference form.");
        if (!active) return;
        setOptions(data);
        setForm(blankForm(defaultDate(data)));
        // The list: the last 30 days.
        const to = data.today;
        const from = addDays(to, -30);
        setRange({ from, to });
        getOutwardRefList(from, to)
          .then((r) => {
            if (active) setList(ok(r, "Unable to load the references."));
          })
          .catch((error) => {
            if (active && !error?.cancelled)
              handleError(error, {
                context: "Outward references",
                fallback: "Unable to load the references.",
              });
          });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, {
          context: "Load outward reference",
          fallback: "Unable to load the outward reference form.",
        });
        setOptions({
          failed: true,
          depts: [],
          types: [],
          modes: [],
          today: "",
          fyFrom: "",
          fyTo: "",
        });
      });
    return () => {
      active = false;
    };
  }, []);

  // "From" choices of a department.
  const loadEmps = async (dept) => {
    const mine = ++empSeq.current;
    if (!dept) {
      setEmps({ dept: "", list: [], loading: false });
      return [];
    }
    setEmps({ dept, list: [], loading: true });
    try {
      const data = ok(
        await getOutwardRefEmps(dept),
        "Unable to load the employees.",
      );
      if (mine === empSeq.current)
        setEmps({ dept, list: data.emps, loading: false });
      return data.emps;
    } catch (error) {
      if (mine === empSeq.current) setEmps({ dept, list: [], loading: false });
      handleError(error, {
        context: "Employees",
        fallback: "Unable to load the employees.",
      });
      return [];
    }
  };

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const setDept = async (dept) => {
    setField("dept", dept);
    const list = await loadEmps(dept);
    // Keep "From" only when that person is in the new department's list.
    setForm((prev) =>
      prev.dept === dept && !list.some((e) => e.value === prev.fromEmp)
        ? { ...prev, fromEmp: "", fromName: "" }
        : prev,
    );
  };

  const resetForm = () => {
    setForm(blankForm(defaultDate(options)));
    setFiles([]);
    setErrors({});
    setEmps({ dept: "", list: [], loading: false });
  };

  const editRecord = (r) => {
    setForm({
      ...blankForm(r.date),
      ...r,
      cancel: r.cancelled,
      cancelRemark: r.cancelRemark,
    });
    setFiles([]);
    setErrors({});
    setShowList(false);
    loadEmps(r.dept);
  };

  // The list (and the dropdown) show the saved reference without reloading.
  const putInList = (record) =>
    setList((prev) => {
      if (!prev || !record) return prev;
      const inRange = record.date >= prev.from && record.date <= prev.to;
      const rest = prev.rows.filter((r) => r.id !== record.id);
      if (!inRange) return { ...prev, rows: rest };
      const rows = prev.rows.some((r) => r.id === record.id)
        ? prev.rows.map((r) => (r.id === record.id ? record : r))
        : [record, ...rest];
      return { ...prev, rows };
    });

  const setRangeField = (name, value) => {
    const next = { ...range, [name]: value };
    setRange(next);
    const e = {};
    if (!next.from) e.from = "Please select the from date.";
    if (!next.to) e.to = "Please select the to date.";
    if (next.from && next.to && next.to < next.from)
      e.to = "The to date can't be before the from date.";
    setRangeErrors(e);
    if (!Object.keys(e).length) loadList(next.from, next.to);
  };

  const handleSave = async () => {
    const next = {};
    if (!form.id) {
      if (!form.date) next.date = "Please select the date.";
      else if (form.date < options.fyFrom || form.date > options.fyTo)
        next.date = "The date must be in the EPP year you are working in.";
    }
    if (!form.dept) next.dept = "Please select the department.";
    if (!form.type) next.type = "Please select the type.";
    if (!form.mode) next.mode = "Please select the mode.";
    if (!form.fromEmp) next.fromEmp = "Please select whom it is from.";
    if (!form.to.trim()) next.to = "Please enter whom it is sent to.";
    if (!form.place.trim()) next.place = "Please enter the place.";
    if (form.cancel && !form.cancelRemark.trim())
      next.cancelRemark = "Please enter why it is cancelled.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    if (form.cancel && !form.cancelled) {
      const yes = await confirmAction(
        `Cancel the reference ${form.docRef}?`,
        "Its outward is removed from the outward list.",
      );
      if (!yes) return;
    }
    setSaving(true);
    try {
      const fields = {
        id: form.id,
        date: form.date,
        dept: form.dept,
        type: form.type,
        mode: form.mode,
        fromEmp: form.fromEmp,
        to: form.to,
        place: form.place,
        subject: form.subject,
        remarks: form.remarks,
        cancel: form.cancel ? "Y" : "",
        cancelRemark: form.cancel ? form.cancelRemark : "",
      };
      const res = await saveOutwardRef(fields, files);
      const data = ok(res, "Unable to save the reference.");
      notifySuccess(res.message);
      putInList(data.record);
      resetForm();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else
        handleError(error, {
          context: "Save reference",
          fallback: "Unable to save the reference.",
        });
    } finally {
      setSaving(false);
    }
  };

  const openDoc = (doc) =>
    openOutwardRefDocument(doc.id).catch((error) =>
      handleError(error, {
        context: "Open document",
        fallback: "Unable to open the document.",
      }),
    );

  const removeDoc = async (doc) => {
    const yes = await confirmAction(
      `Remove the document ${doc.name}?`,
      "It is no longer listed with this reference.",
    );
    if (!yes) return;
    setBusyId(`doc-${doc.id}`);
    try {
      const res = await deleteOutwardRefDoc(doc.id);
      const data = ok(res, "Unable to remove the document.");
      setForm((prev) => ({ ...prev, docs: data.record?.docs || [] }));
      putInList(data.record);
      notifySuccess(res.message);
    } catch (error) {
      handleError(error, {
        context: "Remove document",
        fallback: "Unable to remove the document.",
      });
    } finally {
      setBusyId("");
    }
  };

  const pageTitle = entry?.screen.name || "Outward Reference";
  if (options === null) return <SDLPageLoader />;

  const disabled = saving || options.failed;
  const allRows = list?.rows || [];
  const pickOptions = allRows.map((r) => ({
    value: r.id,
    label: `${r.docRef} - ${r.to}${r.cancelled ? " (CANCELLED)" : ""}`,
  }));
  const q = search.trim().toLowerCase();
  const rows = allRows.filter(
    (r) =>
      !q ||
      [
        showDate(r.date),
        r.docRef,
        r.typeName,
        r.deptName,
        r.fromEmp,
        r.fromName,
        r.to,
        r.place,
        r.subject,
        r.remarks,
      ].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
  );

  const columns = [
    {
      field: "date",
      header: "Date",
      sortable: true,
      style: { width: "7%" },
      className: "text-nowrap",
      body: (r) => showDate(r.date),
    },
    {
      field: "typeName",
      header: "Type",
      sortable: true,
      style: { width: "7%" },
    },
    {
      field: "docRef",
      header: "Reference No",
      sortable: true,
      style: { width: "13%" },
      className: "fw-semibold",
    },
    {
      field: "deptName",
      header: "Department",
      sortable: true,
      style: { width: "9%" },
    },
    {
      field: "fromName",
      header: "From",
      sortable: true,
      style: { width: "10%" },
      body: (r) => (
        <span>
          {r.fromName || r.fromEmp}
          {r.fromName && <span className="text-muted ms-1">({r.fromEmp})</span>}
        </span>
      ),
    },
    { field: "to", header: "To", sortable: true, style: { width: "11%" } },
    { field: "place", header: "Place", sortable: true, style: { width: "7%" } },
    {
      field: "subject",
      header: "Subject",
      style: { width: "13%" },
      body: (r) => r.subject || r.remarks,
    },
    {
      field: "remarks",
      header: "Remarks",
      style: { width: "12%" },
      body: (r) => (
        <>
          {r.remarks}
          {r.cancelled && (
            <div className="epp-orf-cancel-tag">
              Cancelled: {r.cancelRemark}
            </div>
          )}
        </>
      ),
    },
    {
      key: "docs",
      header: "Docs",
      style: { width: "5%" },
      className: "text-center",
      body: (r) =>
        r.docs.length ? (
          <div className="epp-orf-doc-icons">
            {r.docs.map((d) => (
              <button
                key={d.id}
                type="button"
                className="btn btn-link p-0"
                title={d.name}
                aria-label={`Open ${d.name}`}
                onClick={() => openDoc(d)}
              >
                <i className="ti ti-file-download" />
              </button>
            ))}
          </div>
        ) : null,
    },
    {
      key: "act",
      header: "",
      style: { width: "5%" },
      className: "text-center",
      body: (r) => (
        <EditButton
          onClick={() => editRecord(r)}
          ariaLabel={`Edit the reference ${r.docRef}`}
        />
      ),
    },
  ];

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
            const r = allRows.find((x) => x.id === id);
            if (r) editRecord(r);
            else resetForm();
          }}
          placeholder="Select reference to edit"
          search={search}
          onSearch={setSearch}
          searchPlaceholder="Search references..."
          disabled={options.failed}
        />
      </EppPageHeader>

      <div className="card">
        <div className="card-body" ref={barRef}>
          <EppRecordBar
            part="left"
            showList={showList}
            onToggle={() => setShowList((v) => !v)}
            options={pickOptions}
            value={form?.id || ""}
            onPick={(id) => {
              const r = allRows.find((x) => x.id === id);
              if (r) editRecord(r);
              else resetForm();
            }}
            placeholder="Select reference to edit"
            search={search}
            onSearch={setSearch}
            searchPlaceholder="Search references..."
            disabled={options.failed}
          >
            <div className="epp-rbar-field">
              <DateField
                label="From Date"
                required
                value={range.from}
                maxDate={options.today}
                onChange={(v) => setRangeField("from", v)}
                error={rangeErrors.from}
                disabled={listLoading}
              />
            </div>
            <div className="epp-rbar-field">
              <DateField
                label="To Date"
                required
                value={range.to}
                maxDate={options.today}
                onChange={(v) => setRangeField("to", v)}
                error={rangeErrors.to}
                disabled={listLoading}
              />
            </div>
          </EppRecordBar>

          {!showList && form && (
            <form
              ref={formRef}
              className="epp-orf-form"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
            >
              {form.id && (
                <div
                  className={`epp-orf-note mb-3${form.cancelled ? " epp-orf-note-cancel" : ""}`}
                >
                  <span>
                    Reference No: <b>{form.docRef}</b>
                  </span>
                  {form.receiptNo && (
                    <span>
                      Receipt No: <b>{form.receiptNo}</b>
                    </span>
                  )}
                  {form.cancelled && (
                    <span className="fw-semibold">Cancelled</span>
                  )}
                  <span className="text-muted">
                    Cancel to take a new reference.
                  </span>
                </div>
              )}
              <div className="row g-3">
                <div className="col-xl-3 col-md-6">
                  <DateField
                    label="Date"
                    required={!form.id}
                    value={form.date}
                    minDate={options.fyFrom}
                    maxDate={options.fyTo}
                    onChange={(v) => setField("date", v)}
                    error={errors.date}
                    disabled={disabled || Boolean(form.id)}
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <SelectField
                    label="Department"
                    required
                    value={form.dept}
                    options={withValue(
                      options.depts,
                      form.dept,
                      form.deptName || form.dept,
                    )}
                    onChange={setDept}
                    error={errors.dept}
                    disabled={disabled}
                    placeholder="Select department"
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <SelectField
                    label="Type"
                    required
                    value={form.type}
                    options={withValue(
                      options.types,
                      form.type,
                      form.typeName || form.type,
                    )}
                    onChange={(v) => setField("type", v)}
                    error={errors.type}
                    disabled={disabled}
                    placeholder="Select type"
                  />
                </div>
                <div className="col-xl-3 col-md-6">
                  <SelectField
                    label="Mode"
                    required
                    value={form.mode}
                    options={withValue(options.modes, form.mode)}
                    onChange={(v) => setField("mode", v)}
                    error={errors.mode}
                    disabled={disabled}
                    placeholder="Select mode"
                  />
                </div>

                <div className="col-xl-4 col-md-6">
                  <SelectField
                    label="From"
                    required
                    value={form.fromEmp}
                    options={withValue(
                      emps.dept === form.dept ? emps.list : [],
                      form.fromEmp,
                      form.fromName
                        ? `${form.fromEmp} - ${form.fromName}`
                        : form.fromEmp,
                    )}
                    onChange={(v) => setField("fromEmp", v)}
                    error={errors.fromEmp}
                    disabled={disabled || !form.dept || emps.loading}
                    placeholder={
                      !form.dept
                        ? "Select the department first"
                        : emps.loading
                          ? "Loading..."
                          : "Select employee"
                    }
                  />
                </div>
                <div className="col-xl-4 col-md-6">
                  <TextField
                    label="To"
                    required
                    value={form.to}
                    onChange={(v) => setField("to", v)}
                    error={errors.to}
                    disabled={disabled}
                    max={MAX.to}
                  />
                </div>
                <div className="col-xl-4 col-md-6">
                  <TextField
                    label="Place"
                    required
                    value={form.place}
                    onChange={(v) => setField("place", v)}
                    error={errors.place}
                    disabled={disabled}
                    max={MAX.place}
                  />
                </div>

                <div className="col-xl-6">
                  <TextField
                    label="Subject"
                    value={form.subject}
                    onChange={(v) => setField("subject", v)}
                    error={errors.subject}
                    disabled={disabled}
                    max={MAX.subject}
                  />
                </div>
                <div className="col-xl-6">
                  <TextField
                    label="Remarks"
                    value={form.remarks}
                    onChange={(v) => setField("remarks", v)}
                    error={errors.remarks}
                    disabled={disabled}
                    max={MAX.remarks}
                  />
                </div>

                {form.docs.length > 0 && (
                  <div className="col-12">
                    <label className="form-label d-block">
                      Attached Documents
                    </label>
                    <div className="epp-orf-docs">
                      {form.docs.map((d) => (
                        <span key={d.id} className="epp-orf-doc">
                          <button
                            type="button"
                            className="btn btn-link p-0 epp-orf-doc-name"
                            onClick={() => openDoc(d)}
                            title="Open"
                          >
                            <i className="ti ti-file-text me-1" />
                            {d.name}
                          </button>
                          <button
                            type="button"
                            className="btn btn-link p-0 epp-orf-doc-x"
                            onClick={() => removeDoc(d)}
                            disabled={Boolean(busyId) || saving}
                            aria-label={`Remove ${d.name}`}
                            title="Remove"
                          >
                            <i className="ti ti-x" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div className="col-xl-6">
                  <EppFilePicker
                    label={form.docs.length ? "Add Documents" : "Documents"}
                    files={files}
                    onChange={(f) => {
                      setFiles(f);
                      setErrors((p) => ({ ...p, documents: "" }));
                    }}
                    max={options.docMaxFiles || 10}
                    maxTotalBytes={(options.docMaxTotalMb || 7) * 1024 * 1024}
                    error={errors.documents}
                    onReject={(message) => notifyWarning(message)}
                    disabled={disabled}
                  />
                </div>

                {form.id && (
                  <>
                    <div className="col-xl-3 col-md-6">
                      <FieldLabel label="Cancel Outward" />
                      <div className="form-check form-switch epp-orf-switch">
                        <input
                          id="epp-orf-cancel"
                          type="checkbox"
                          className="form-check-input"
                          checked={form.cancel}
                          onChange={(e) => setField("cancel", e.target.checked)}
                          disabled={disabled}
                        />
                        <label
                          className="form-check-label"
                          htmlFor="epp-orf-cancel"
                        >
                          {form.cancel ? "Yes" : "No"}
                        </label>
                      </div>
                    </div>
                    {form.cancel && (
                      <div className="col-xl-9 col-md-6">
                        <TextField
                          label="Cancel Remark"
                          required
                          value={form.cancelRemark}
                          onChange={(v) => setField("cancelRemark", v)}
                          error={errors.cancelRemark}
                          disabled={disabled}
                          max={MAX.cancelRemark}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="epp-orf-btns">
                <SaveButton
                  type="submit"
                  onClick={undefined}
                  isSubmitting={saving}
                  isEditing={Boolean(form.id)}
                  disabled={options.failed}
                />
                <CancelButton onClick={resetForm} disabled={saving} />
              </div>
            </form>
          )}

          {showList && (
            <>
              {list && (
                <div className="epp-orf-count">
                  {showDate(list.from)} to {showDate(list.to)}:{" "}
                  <b>{list.rows.length}</b> reference(s)
                  {q && ` · ${rows.length} match the search`}
                </div>
              )}
              <SDLDataTable
                data={listLoading ? [] : rows}
                columns={columns}
                dataKey="id"
                loading={listLoading}
                rows={25}
                removableSort
                tableStyle={{ minWidth: "1300px", tableLayout: "fixed" }}
                className="epp-orf-dt"
                rowClassName={(r) => (r.cancelled ? "epp-orf-row-cancel" : "")}
                emptyMessage={
                  listLoading
                    ? "Loading..."
                    : allRows.length
                      ? "No reference matches the search."
                      : "No references in this period."
                }
              />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppOutwardRef;
