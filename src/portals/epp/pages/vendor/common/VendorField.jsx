import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLReactMultiSelect from "../../../../../shared/components/form/SDLReactMultiSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";

/*
 * One field of the Vendor Master forms (Customer, Supplier, ...), with its label and error:
 *   type  text (saved in capitals) | textarea (capitals) | email (as typed) | formula (as typed) | number |
 *         select | multi | date | check
 * value is a string ("Y" / "N" for check; an array for multi); onChange(name, value).
 */
const VendorField = ({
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
  idPrefix = "epp-vnd",
}) => {
  const id = `${idPrefix}-${name}`;

  if (type === "check") {
    return (
      <div className="form-check epp-vnd-check">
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
    <label className="form-label" htmlFor={type === "select" || type === "multi" || type === "date" ? undefined : id}>
      {label}
      {required && <span className="text-danger ms-1">*</span>}
    </label>
  );
  const feedback = error && <div className="invalid-feedback d-block">{error}</div>;

  if (type === "select") {
    return (
      <>
        {head}
        {/* "is-invalid" on the wrapper: focusFirstInvalid() then puts the cursor in the select. */}
        <div className={error ? "is-invalid" : undefined}>
          <SDLReactSelect
            value={value}
            options={options || []}
            onChange={(next) => onChange(name, next || "")}
            isDisabled={disabled}
            isLoading={isLoading}
            hasError={Boolean(error)}
            maxShown={100}
          />
        </div>
        {feedback}
      </>
    );
  }

  if (type === "multi") {
    return (
      <>
        {head}
        <div className={error ? "is-invalid" : undefined}>
          <SDLReactMultiSelect
            value={Array.isArray(value) ? value : []}
            options={options || []}
            onChange={(next) => onChange(name, next)}
            isDisabled={disabled}
            isLoading={isLoading}
            hasError={Boolean(error)}
          />
        </div>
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

  if (type === "textarea") {
    return (
      <>
        {head}
        <textarea
          id={id}
          className={`form-control epp-ct-upper${error ? " is-invalid" : ""}`}
          style={{ height: "auto", minHeight: 70 }}
          rows={3}
          value={value ?? ""}
          onChange={(event) => onChange(name, event.target.value)}
          maxLength={maxLength || undefined}
          disabled={disabled}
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

export default VendorField;
