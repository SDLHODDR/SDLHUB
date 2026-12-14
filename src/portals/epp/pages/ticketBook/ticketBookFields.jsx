import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import { FieldError, FieldLabel } from "../attendance/AttendanceFields";

/*
 * Fields of the ticket screens not covered by AttendanceFields:
 *   CreatableField  a picker that also takes a new value typed in (old "selectize-add"),
 *   TextField       a text input (saved in capitals unless `plain`),
 *   TimeField       HH:MM (24 hours).
 * Required fields have a red *, the error shows under the field.
 */

export const CreatableField = ({ label, required, value, options, onChange, onAdd, error, disabled, placeholder }) => (
  <>
    <FieldLabel label={label} required={required} />
    <div className={error ? "is-invalid" : ""}>
      <SDLReactSelect
        value={value}
        options={options}
        onChange={(next) => onChange(next || "")}
        allowAddNew
        onAddNew={(text) => onAdd(text)}
        isDisabled={disabled}
        hasError={Boolean(error)}
        placeholder={placeholder}
      />
    </div>
    <FieldError error={error} />
  </>
);

export const TextField = ({ id, label, required, value, onChange, error, disabled, maxLength, plain, inputMode }) => (
  <>
    <FieldLabel label={label} required={required} htmlFor={id} />
    <input
      id={id}
      type="text"
      className={`form-control${error ? " is-invalid" : ""}${plain ? "" : " epp-ct-upper"}`}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
      maxLength={maxLength}
      disabled={disabled}
      inputMode={inputMode}
      autoComplete="off"
    />
    <FieldError error={error} />
  </>
);

export const TimeField = ({ id, label, value, onChange, error, disabled }) => (
  <>
    <FieldLabel label={label} htmlFor={id} />
    <input
      id={id}
      type="time"
      className={`form-control${error ? " is-invalid" : ""}`}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
    />
    <FieldError error={error} />
  </>
);
