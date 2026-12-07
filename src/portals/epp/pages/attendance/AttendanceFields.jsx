import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import { isoToDate, toISODate } from "../../../../shared/utils/formatUtils";

/*
 * Form fields of the Admin > Attendance screens (ePortal standard: red * on required
 * fields, the error under the field; the wrapper carries "is-invalid" so focusFirstInvalid
 * finds pickers too).
 */

export const FieldLabel = ({ label, required, htmlFor }) => (
  <label className="form-label" htmlFor={htmlFor}>
    {label}
    {required && <span className="text-danger ms-1">*</span>}
  </label>
);

const FieldError = ({ error }) => (error ? <div className="invalid-feedback d-block">{error}</div> : null);

export const SelectField = ({ label, required, value, options, onChange, error, disabled, placeholder, clearable }) => (
  <>
    {label && <FieldLabel label={label} required={required} />}
    <div className={error ? "is-invalid" : ""}>
      <SDLReactSelect
        value={value}
        options={options}
        onChange={(next) => onChange(next || "")}
        isClearable={Boolean(clearable)}
        isDisabled={disabled}
        hasError={Boolean(error)}
        placeholder={placeholder}
      />
    </div>
    <FieldError error={error} />
  </>
);

export const DateField = ({ label, required, value, onChange, error, disabled, minDate, maxDate }) => (
  <>
    {label && <FieldLabel label={label} required={required} />}
    <SDLCalendar
      value={isoToDate(value)}
      onChange={(date) => onChange(date ? toISODate(date) : "")}
      minDate={minDate ? isoToDate(minDate) : undefined}
      maxDate={maxDate ? isoToDate(maxDate) : undefined}
      allowAllDates
      showHolidays={false}
      disabled={disabled}
      inputClassName={error ? "is-invalid" : ""}
    />
    <FieldError error={error} />
  </>
);

export { FieldError };
