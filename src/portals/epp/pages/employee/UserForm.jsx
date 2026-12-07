import { useState } from "react";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import VendorField from "../vendor/common/VendorField";
import { saveUser } from "../../services/eppUserService";
import AccessChecks from "./AccessChecks";

const EMPTY = {
  EMP_CODE: "",
  CODE: "",
  PASSWD_FREQ: "",
  STATUS: "N",
  sites: [],
  profiles: [],
  depts: [],
  payroll: [],
  attendance: [],
  fy: [],
};

/*
 * The old User Maintenance form for one employee. `record` null = nothing picked: a new login
 * typed in by hand (its employee code follows the login id, as the old page). Login id is
 * entered only when there is no login yet. onSaved(user).
 */
const UserForm = ({ record, setup, onSaved, onCancel }) => {
  const initial = { ...EMPTY, ...(record?.basic || {}) };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const options = setup.options || {};
  const sizes = setup.sizes?.BCS_USERS || {};
  const disabled = saving;
  const newLogin = !record || record.isNew;

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSave = async () => {
    if (disabled) return;
    const next = {};
    if (newLogin && !values.CODE.trim()) next.CODE = "Please enter the login id.";
    if (!values.PASSWD_FREQ) next.PASSWD_FREQ = "Please select the password frequency.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = await saveUser(record?.code || "", values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save user", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const field = (name, label, type, optionsKey, required, extra = {}) => (
    <VendorField
      type={type}
      name={name}
      label={label}
      value={values[name]}
      onChange={setField}
      options={optionsKey ? options[optionsKey] || [] : undefined}
      required={required}
      error={errors[name]}
      disabled={disabled}
      maxLength={sizes[name]}
      idPrefix="epp-usr"
      {...extra}
    />
  );
  const checks = (name, label, optionsKey) => (
    <AccessChecks
      name={name}
      label={label}
      options={options[optionsKey] || []}
      value={values[name]}
      onChange={setField}
      disabled={disabled}
      error={errors[name]}
    />
  );

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      <div className="row g-3">
        <div className="col-xl-3 col-md-4 col-sm-6">
          {field("EMP_CODE", "Employee Code", "text", null, true, {
            disabled: true,
            value: record ? values.EMP_CODE : values.CODE.toUpperCase(),
          })}
        </div>
        <div className="col-xl-3 col-md-4 col-sm-6">
          {field("CODE", "Login Id", "text", null, true, { disabled: disabled || !newLogin })}
        </div>
        <div className="col-xl-3 col-md-4 col-sm-6">
          {field("PASSWD_FREQ", "Password Frequency", "select", "frequencies", true)}
        </div>
        <div className="col-xl-3 col-md-4 col-sm-6">{field("STATUS", "Active", "check")}</div>
        <div className="col-12">{field("sites", "Site Access", "multi", "sites")}</div>
        <div className="col-12">{field("profiles", "Profile Access", "multi", "profiles")}</div>
        <div className="col-12">{checks("depts", "Department Access", "depts")}</div>
        <div className="col-12">{checks("payroll", "Payroll Access", "payrollGroups")}</div>
        <div className="col-12">{checks("attendance", "Attendance Access", "payrollGroups")}</div>
        <div className="col-12">{field("fy", "FY Access", "multi", "years")}</div>
      </div>

      <div className="epp-vnd-form-actions">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
        <CancelButton
          onClick={() => {
            if (record && onCancel) {
              onCancel(); // as the old page: back to the empty form
              return;
            }
            setValues(initial);
            setErrors({});
          }}
          disabled={saving}
        />
      </div>
    </form>
  );
};

export default UserForm;
