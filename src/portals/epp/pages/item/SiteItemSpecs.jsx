import { useRef, useState } from "react";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { deleteSiteItemSpec, saveSiteItemSpec } from "../../services/eppItemService";

const PRINT_OPTIONS = [
  { value: "Y", label: "Yes" },
  { value: "N", label: "No" },
];
const EMPTY = { id: "", SPECS: "", PRINT: "" };

/*
 * The item's specifications at the site (old site_item.php grid): add, change, delete.
 * Saved straight away (they aren't part of the authorization). onChanged(specs).
 */
const SiteItemSpecs = ({ item, maxLength, readOnly, onChanged }) => {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");
  const formRef = useRef(null);
  const specs = item.specs || [];

  const set = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const showErrors = (next) => {
    setErrors(next);
    focusFirstInvalid(formRef.current);
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    if (!form.SPECS.trim()) next.SPECS = "Please enter the specification.";
    if (!form.PRINT) next.PRINT = "Please select whether it's printable.";
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    setSaving(true);
    try {
      const res = await saveSiteItemSpec(item.code, form.id, form.SPECS, form.PRINT);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onChanged(res.data.specs);
      setForm(EMPTY);
      setErrors({});
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) showErrors(error.data.errors);
      else handleError(error, { context: "Save specification", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    if (deleting) return;
    const ok = await confirmAction("Delete this specification?", row.SPECS, { confirmButtonClass: "dreampos-btn-danger" });
    if (!ok) return;
    setDeleting(row.id);
    try {
      const res = await deleteSiteItemSpec(item.code, row.id);
      if (!res?.status) throw new Error(res?.message || "Unable to delete.");
      notifySuccess(res.message || "Deleted.");
      onChanged(res.data.specs);
      if (form.id === row.id) setForm(EMPTY);
    } catch (error) {
      handleError(error, { context: "Delete specification", fallback: "Unable to delete." });
    } finally {
      setDeleting("");
    }
  };

  const columns = [
    { header: "#", body: (_row, options) => options.rowIndex + 1, style: { width: "50px" } },
    { header: "Specification Description", field: "SPECS" },
    {
      header: "Printable",
      body: (row) => (row.PRINT === "Y" ? "Yes" : row.PRINT === "N" ? "No" : "-"),
      style: { width: "110px" },
    },
    ...(readOnly
      ? []
      : [
          {
            header: "Action",
            alignHeader: "center",
            body: (row) => (
              <div className="d-flex justify-content-center gap-2">
                <EditButton
                  onClick={() => {
                    setForm({ id: row.id, SPECS: row.SPECS, PRINT: row.PRINT });
                    setErrors({});
                  }}
                  disabled={saving || Boolean(deleting)}
                  ariaLabel="Change specification"
                />
                <DeleteButton
                  onClick={() => handleDelete(row)}
                  loading={deleting === row.id}
                  disabled={saving || Boolean(deleting)}
                  ariaLabel="Delete specification"
                />
              </div>
            ),
            style: { width: "110px", textAlign: "center" },
          },
        ]),
  ];

  return (
    <div className="epp-ct-sec mt-3">
      <div className="epp-ct-section">
        <i className="ti ti-list-details" />
        Specification
        <span className="epp-mst-count ms-2">{specs.length}</span>
      </div>

      {!readOnly && (
        <form
          ref={formRef}
          noValidate
          className="epp-item-spec-form"
          onSubmit={(event) => {
            event.preventDefault();
            handleSave();
          }}
        >
          <div className="epp-item-spec-text">
            <label className="form-label" htmlFor="epp-sitm-spec">
              {form.id ? "Change Specification" : "Specification Description"}
              <span className="text-danger ms-1">*</span>
            </label>
            <input
              id="epp-sitm-spec"
              type="text"
              className={`form-control${errors.SPECS ? " is-invalid" : ""}`}
              value={form.SPECS}
              onChange={(event) => set("SPECS", event.target.value)}
              maxLength={maxLength || undefined}
              disabled={saving}
              autoComplete="off"
            />
            {errors.SPECS && <div className="invalid-feedback d-block">{errors.SPECS}</div>}
          </div>
          <div className="epp-item-spec-print">
            <label className="form-label">
              Printable<span className="text-danger ms-1">*</span>
            </label>
            <SDLReactSelect
              value={form.PRINT}
              options={PRINT_OPTIONS}
              onChange={(next) => set("PRINT", next || "")}
              isDisabled={saving}
              isClearable={false}
              hasError={Boolean(errors.PRINT)}
            />
            {errors.PRINT && <div className="invalid-feedback d-block">{errors.PRINT}</div>}
          </div>
          <div className="epp-item-spec-actions">
            <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(form.id)} />
            <CancelButton
              onClick={() => {
                setForm(EMPTY);
                setErrors({});
              }}
              disabled={saving}
            />
          </div>
        </form>
      )}

      <SDLDataTable
        data={specs}
        columns={columns}
        dataKey="id"
        paginator={specs.length > 25}
        rows={25}
        tableStyle={{ minWidth: "600px" }}
        emptyMessage="No specifications yet."
      />
    </div>
  );
};

export default SiteItemSpecs;
