import { FieldError, FieldLabel } from "../attendance/AttendanceFields";

/* Text field of the Outward form (ePortal standard: red * when required, error below). */

export const TextField = ({
  label,
  required,
  value,
  onChange,
  error,
  disabled,
  max,
  inputMode,
}) => (
  <>
    <FieldLabel label={label} required={required} />
    <input
      type="text"
      className={`form-control${error ? " is-invalid" : ""}`}
      value={value}
      maxLength={max}
      inputMode={inputMode}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      autoComplete="off"
    />
    <FieldError error={error} />
  </>
);
