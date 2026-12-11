import { useCallback, useEffect, useMemo, useState } from "react";
import { getVisitors, saveVisitor } from "../../../services/mastersService";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLTimeSelect from "../../../../../shared/components/form/SDLTimeSelect";
import SDLSelect from "../../../../../shared/components/form/SDLSelect";
import { MasterModal, MasterPage, StatusPill } from "./MasterLayout";
import { cutToBytes, fieldErrors, showDate, toDate, toYmd } from "./masterUtils";

/*
 * Maintenance > Visitor Master (EPT_VISITORS): visitors welcomed by name on the reception
 * standee / digital board, on the visit date between the From and To time.
 */

const today = () => toYmd(new Date());
const EMPTY = { id: "", name: "", descr: "", visitDate: "", fromTime: "09:00", toTime: "18:00", status: "A" };

const VisitorMaster = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getVisitors();
      setRows(res?.status && Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      notifyError(error?.message || "Unable to load the visitors.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect
  }, [load]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        (r.V_NAME || "").toLowerCase().includes(q) ||
        (r.DESCR || "").toLowerCase().includes(q) ||
        showDate(r.VISIT_DATE).toLowerCase().includes(q),
    );
  }, [rows, searchQuery]);

  const openAdd = () => {
    setForm({ ...EMPTY, visitDate: today() });
    setErrors({});
  };

  const openEdit = (row) => {
    setForm({
      id: String(row.ID),
      name: row.V_NAME || "",
      descr: row.DESCR || "",
      visitDate: row.VISIT_DATE || "",
      fromTime: row.FROM_TIME || "",
      toTime: row.TO_TIME || "",
      status: row.STATUS === "C" ? "C" : "A",
    });
    setErrors({});
  };

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Enter the visitor's name.";
    if (!form.descr.trim()) e.descr = "Enter the company / designation.";
    if (!form.visitDate) e.visitDate = "Select the visit date.";
    if (!form.fromTime) e.fromTime = "Select the start time.";
    if (!form.toTime) e.toTime = "Select the end time.";
    else if (form.fromTime && form.toTime <= form.fromTime) e.toTime = "End time must be after the start time.";
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    try {
      const res = await saveVisitor({ ...form, name: form.name.trim(), descr: form.descr.trim() });
      if (!res?.status) {
        notifyError(res?.message || "Unable to save the visitor.");
        return;
      }
      notifySuccess(res.message);
      setForm(null);
      load();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid();
      } else {
        notifyError(error?.message || "Unable to save the visitor.");
      }
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      field: "V_NAME",
      header: "Visitor",
      sortable: true,
      style: { width: "24%" },
      body: (r) => <span className="fw-semibold">{r.V_NAME || "-"}</span>,
    },
    {
      field: "DESCR",
      header: "Company / Designation",
      style: { width: "28%", maxWidth: 0 },
      body: (r) => (
        <div className="text-truncate" title={r.DESCR}>
          {r.DESCR || "-"}
        </div>
      ),
    },
    { field: "VISIT_DATE", header: "Visit Date", sortable: true, style: { width: "13%" }, body: (r) => showDate(r.VISIT_DATE) },
    {
      header: "Shown",
      style: { width: "12%" },
      body: (r) => <span className="text-nowrap">{r.FROM_TIME && r.TO_TIME ? `${r.FROM_TIME} – ${r.TO_TIME}` : "-"}</span>,
    },
    { field: "STATUS", header: "Status", sortable: true, style: { width: "14%" }, body: (r) => <StatusPill status={r.STATUS} onBoard={r.ON_BOARD} /> },
    {
      header: "Action",
      style: { width: "9%" },
      body: (r) => <SDLActionButtons row={r} align="start" actions={[{ key: "edit", label: "Edit visitor", onClick: openEdit }]} />,
    },
  ];

  return (
    <>
      <MasterPage
        title="Visitor Master"
        addLabel="Add Visitor"
        onAdd={openAdd}
        searchQuery={searchQuery}
        onSearch={setSearchQuery}
        searchPlaceholder="Search visitors..."
        hint="Active visitors are welcomed on the reception board on the visit date, between the From and To time."
        data={filtered}
        columns={columns}
        loading={loading}
        emptyMessage={searchQuery ? "No visitors match your search." : "No visitors found."}
      />

      {form && (
        <MasterModal
          title={form.id ? "Edit Visitor" : "Add Visitor"}
          onClose={() => setForm(null)}
          onSave={save}
          saving={saving}
          isEditing={Boolean(form.id)}
        >
          <div className="row g-3">
            <div className="col-12">
              <label className="form-label" htmlFor="vm-name">
                Visitor Name <span className="text-danger">*</span>
              </label>
              <input
                id="vm-name"
                className={`form-control ${errors.name ? "is-invalid" : ""}`}
                value={form.name}
                onChange={(e) => setField("name", cutToBytes(e.target.value, 50))}
                disabled={saving}
                placeholder="e.g. Dr. A. Kulkarni"
              />
              {errors.name && <div className="invalid-feedback">{errors.name}</div>}
            </div>
            <div className="col-12">
              <label className="form-label" htmlFor="vm-descr">
                Company / Designation <span className="text-danger">*</span>
              </label>
              <input
                id="vm-descr"
                className={`form-control ${errors.descr ? "is-invalid" : ""}`}
                value={form.descr}
                onChange={(e) => setField("descr", cutToBytes(e.target.value, 50))}
                disabled={saving}
                placeholder="Shown under the name on the board"
              />
              {errors.descr && <div className="invalid-feedback">{errors.descr}</div>}
            </div>
            <div className="col-md-6">
              <label className="form-label">
                Visit Date <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                value={toDate(form.visitDate)}
                onChange={(d) => setField("visitDate", toYmd(d))}
                allowAllDates
                showHolidays={false}
                disabled={saving}
                inputClassName={errors.visitDate ? "is-invalid p-invalid" : ""}
              />
              {errors.visitDate && <div className="invalid-feedback d-block">{errors.visitDate}</div>}
            </div>
            <div className="col-md-6">
              <label className="form-label">
                Status <span className="text-danger">*</span>
              </label>
              <SDLSelect value={form.status} onChange={(e) => setField("status", e.target.value)} disabled={saving}>
                <option value="A">Active</option>
                <option value="C">Closed</option>
              </SDLSelect>
            </div>
            <div className="col-md-6">
              <label className="form-label">
                From Time <span className="text-danger">*</span>
              </label>
              <SDLTimeSelect
                id="vm-from"
                name="fromTime"
                value={form.fromTime}
                onChange={(e) => setField("fromTime", e.target.value)}
                disabled={saving}
                hasError={Boolean(errors.fromTime)}
              />
              {errors.fromTime && <div className="invalid-feedback d-block">{errors.fromTime}</div>}
            </div>
            <div className="col-md-6">
              <label className="form-label">
                To Time <span className="text-danger">*</span>
              </label>
              <SDLTimeSelect
                id="vm-to"
                name="toTime"
                value={form.toTime}
                onChange={(e) => setField("toTime", e.target.value)}
                disabled={saving}
                hasError={Boolean(errors.toTime)}
              />
              {errors.toTime && <div className="invalid-feedback d-block">{errors.toTime}</div>}
            </div>
          </div>
        </MasterModal>
      )}
    </>
  );
};

export default VisitorMaster;
