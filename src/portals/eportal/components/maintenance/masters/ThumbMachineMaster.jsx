import { useCallback, useEffect, useMemo, useState } from "react";
import { getThumbMachines, saveThumbMachine } from "../../../services/mastersService";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import { MasterModal, MasterPage } from "./MasterLayout";
import { cutToBytes, fieldErrors } from "./masterUtils";

/*
 * Maintenance > Thumb Machine Master (EPT_MACHINE_MASTER).
 * Machine ID = the controller number the attendance machine sends with each punch; the
 * name is what the Attendance Log shows as the punch location.
 */

const EMPTY = { id: "", name: "" };

const ThumbMachineMaster = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState(null); // null = closed
  const [isNew, setIsNew] = useState(true);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getThumbMachines();
      setRows(res?.status && Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      notifyError(error?.message || "Unable to load the machines.");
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
    return rows.filter((r) => String(r.ID).includes(q) || (r.MACHINE_NAME || "").toLowerCase().includes(q));
  }, [rows, searchQuery]);

  const openAdd = () => {
    const next = rows.reduce((max, r) => Math.max(max, Number(r.ID) || 0), 0) + 1;
    setIsNew(true);
    setForm({ ...EMPTY, id: String(next) });
    setErrors({});
  };

  const openEdit = (row) => {
    setIsNew(false);
    setForm({ id: String(row.ID), name: row.MACHINE_NAME || "" });
    setErrors({});
  };

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const validate = () => {
    const e = {};
    if (!/^\d{1,10}$/.test(form.id) || Number(form.id) < 1) e.id = "Enter the machine ID (a whole number).";
    else if (isNew && rows.some((r) => String(r.ID) === form.id)) e.id = `Machine ID ${form.id} already exists.`;
    if (!form.name.trim()) e.name = "Enter the machine name.";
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
      const res = await saveThumbMachine({ id: form.id, name: form.name.trim(), isNew });
      if (!res?.status) {
        notifyError(res?.message || "Unable to save the machine.");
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
        notifyError(error?.message || "Unable to save the machine.");
      }
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { field: "ID", header: "Machine ID", sortable: true, style: { width: "130px" } },
    { field: "MACHINE_NAME", header: "Machine Name / Location", sortable: true },
    {
      header: "Last Changed",
      style: { width: "220px" },
      body: (r) => (
        <span className="text-muted small">
          {r.CHG_ON || "-"}
          {r.CHG_BY_NAME?.trim() ? ` · ${r.CHG_BY_NAME}` : ""}
        </span>
      ),
    },
    {
      header: "Action",
      style: { width: "90px" },
      body: (r) => (
        <SDLActionButtons row={r} align="start" actions={[{ key: "edit", label: "Edit machine", onClick: openEdit }]} />
      ),
    },
  ];

  return (
    <>
      <MasterPage
        title="Thumb Machine Master"
        addLabel="Add Machine"
        onAdd={openAdd}
        searchQuery={searchQuery}
        onSearch={setSearchQuery}
        searchPlaceholder="Search machines..."
        hint="The machine name is shown as the punch location in the Attendance Log."
        data={filtered}
        columns={columns}
        loading={loading}
        emptyMessage={searchQuery ? "No machines match your search." : "No machines found."}
      />

      {form && (
        <MasterModal
          title={isNew ? "Add Thumb Machine" : "Edit Thumb Machine"}
          onClose={() => setForm(null)}
          onSave={save}
          saving={saving}
          isEditing={!isNew}
        >
          <div className="mb-3">
            <label className="form-label" htmlFor="tm-id">
              Machine ID <span className="text-danger">*</span>
            </label>
            <input
              id="tm-id"
              className={`form-control ${errors.id ? "is-invalid" : ""}`}
              value={form.id}
              onChange={(e) => setField("id", e.target.value.replace(/\D/g, "").slice(0, 10))}
              disabled={!isNew || saving}
              inputMode="numeric"
            />
            {errors.id ? (
              <div className="invalid-feedback">{errors.id}</div>
            ) : (
              <small className="text-muted">
                {isNew
                  ? "The controller number set on the machine (it comes with every punch)."
                  : "The machine ID cannot be changed: past punches refer to it."}
              </small>
            )}
          </div>
          <div className="mb-1">
            <label className="form-label" htmlFor="tm-name">
              Machine Name / Location <span className="text-danger">*</span>
            </label>
            <input
              id="tm-name"
              className={`form-control ${errors.name ? "is-invalid" : ""}`}
              value={form.name}
              onChange={(e) => setField("name", cutToBytes(e.target.value, 100))}
              disabled={saving}
              placeholder="e.g. 5th Floor Main In"
              autoFocus={!isNew}
            />
            {errors.name && <div className="invalid-feedback">{errors.name}</div>}
          </div>
        </MasterModal>
      )}
    </>
  );
};

export default ThumbMachineMaster;
