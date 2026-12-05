import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";

/*
 * One field of the Customer forms, with its label and error:
 *   type  text (saved in capitals) | email (as typed) | number | select | date | check
 * value is a string ("Y" / "N" for check); onChange(name, value).
 */
const CustField = ({
  type = "text",
  name,
  label,
  value,
  onChange,
  options,
  required = false,
  error,
  disabled = false,
  maxLength,
  isLoading = false,
  idPrefix = "epp-cust",
}) => {
  const id = `${idPrefix}-${name}`;

  if (type === "check") {
    return (
      <div className="form-check epp-cust-check">
        <input
          id={id}
          type="checkbox"
          className="form-check-input"
          checked={value === "Y"}
          onChange={(event) => onChange(name, event.target.checked ? "Y" : "N")}
          disabled={disabled}
        />
        <label className="form-check-label" htmlFor={id}>
          {label}
        </label>
      </div>
    );
  }

  const head = (
    <label className="form-label" htmlFor={type === "select" || type === "date" ? undefined : id}>
      {label}
      {required && <span className="text-danger ms-1">*</span>}
    </label>
  );
  const feedback = error && <div className="invalid-feedback d-block">{error}</div>;

  if (type === "select") {
    return (
      <>
        {head}
        <SDLReactSelect
          value={value}
          options={options || []}
          onChange={(next) => onChange(name, next || "")}
          isDisabled={disabled}
          isLoading={isLoading}
          hasError={Boolean(error)}
        />
        {feedback}
      </>
    );
  }

  if (type === "date") {
    return (
      <>
        {head}
        <SDLCalendar
          value={isoToDate(value)}
          onChange={(date) => onChange(name, date ? toISODate(date) : "")}
          allowAllDates
          showHolidays={false}
          disabled={disabled}
          inputClassName={error ? "is-invalid" : ""}
        />
        {feedback}
      </>
    );
  }

  return (
    <>
      {head}
      <input
        id={id}
        type="text"
        inputMode={type === "number" ? "decimal" : type === "email" ? "email" : undefined}
        className={`form-control${error ? " is-invalid" : ""}${type === "text" ? " epp-ct-upper" : ""}`}
        value={value ?? ""}
        onChange={(event) => onChange(name, event.target.value)}
        maxLength={maxLength || undefined}
        disabled={disabled}
        autoComplete="off"
      />
      {feedback}
    </>
  );
};

export default CustField;
