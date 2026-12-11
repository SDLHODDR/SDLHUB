import { useEffect, useMemo, useState } from "react";
import SDLReactMultiSelect from "../../../../shared/components/form/SDLReactMultiSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import {
  addProfileUsers,
  getProfileUserCandidates,
} from "../../services/profileMaintenanceService";

/*
 * "Add Employees" popup on Profile Maintenance -> Profile Users.
 * Lists active employees who are not yet in the profile; pick one or more and save.
 */
const AddProfileUsersModal = ({ profileId, profileName, onClose, onSaved }) => {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getProfileUserCandidates(profileId)
      .then((res) => {
        if (!alive) return;
        setCandidates(res?.status ? res.data || [] : []);
        // Show why the list is empty (e.g. no access) instead of a bare "No options".
        if (!res?.status) setError(res?.message || "Unable to load employees.");
      })
      .catch((err) => alive && handleError(err, { context: "Load employees", fallback: "Unable to load employees." }))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [profileId]);

  const options = useMemo(
    () =>
      candidates.map((c) => ({
        value: c.empCode,
        label: `${c.empCode} - ${c.empName}${c.department ? ` (${c.department})` : ""}`,
      })),
    [candidates],
  );

  const handleSave = async () => {
    if (!selected.length) {
      setError("Select at least one employee");
      focusFirstInvalid();
      return;
    }
    try {
      setSaving(true);
      const res = await addProfileUsers(profileId, selected);
      if (res?.status) {
        notifySuccess(res.message || "Employees added to the profile.");
        onSaved?.();
        onClose();
      } else {
        setError(res?.errors?.empCodes || res?.message || "Unable to add employees.");
      }
    } catch (err) {
      const fieldErr = err?.data?.errors?.empCodes || err?.response?.data?.errors?.empCodes;
      if (fieldErr) {
        setError(fieldErr);
        focusFirstInvalid();
      } else {
        handleError(err, { context: "Add profile users", fallback: "Unable to add employees." });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="modal fade show" style={{ display: "block" }} tabIndex="-1">
        <div className="modal-dialog modal-lg modal-dialog-centered">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">
                Add Employees
                {profileName && <small className="text-muted fw-normal ms-2">to {profileName}</small>}
              </h4>
              <button type="button" className="close" aria-label="Close" onClick={onClose} disabled={saving}>
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="modal-body">
              <label className="form-label">
                Employees <span className="text-danger">*</span>
              </label>
              <div className={error ? "is-invalid" : ""}>
                <SDLReactMultiSelect
                  value={selected}
                  options={options}
                  isLoading={loading}
                  isDisabled={saving}
                  hasError={Boolean(error)}
                  placeholder={loading ? "Loading employees..." : "Search by code or name"}
                  onChange={(vals) => {
                    setSelected(vals);
                    if (vals.length) setError("");
                  }}
                />
              </div>
              {error ? (
                <div className="invalid-feedback d-block">{error}</div>
              ) : (
                <small className="text-muted d-block mt-1">
                  {selected.length
                    ? `${selected.length} employee${selected.length > 1 ? "s" : ""} selected`
                    : "Only active employees who are not already in this profile are listed."}
                </small>
              )}
            </div>

            <div className="modal-footer">
              <SaveButton className="me-2" onClick={handleSave} isSubmitting={saving} disabled={loading}>
                Add
              </SaveButton>
              <CancelButton onClick={onClose} disabled={saving} />
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop fade show"></div>
    </>
  );
};

export default AddProfileUsersModal;
