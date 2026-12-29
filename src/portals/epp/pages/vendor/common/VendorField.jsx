import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLReactMultiSelect from "../../../../../shared/components/form/SDLReactMultiSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import { Calendar } from "primereact/calendar";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import TickBox from "../../../components/common/EppTickBox";

/*
 * One field of the Vendor Master forms (Customer, Supplier, ...), with its label and error:
 *   type  text (saved in capitals) | textarea (capitals) | email (as typed) | formula (as typed) |
 *         formulaArea (3-line textarea, as typed; line breaks become spaces, so it stays one line) | number |
 *         select | multi | date | month (YYYY-MM) | check
 * value is a string ("Y" / "N" for check; an array for multi); onChange(name, value).
 * select: onSearch(text) is called as the user types (to load matching options); placeholder replaces "Please Select";
 *         onAddNew(text) lets the user type a value that isn't in the list ("Add new ..."), resolving to { value, label }.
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
  onSearch,
  placeholder,
  onAddNew,
}) => {
  const id = `${idPrefix}-${name}`;

  if (type === "check") {
    return (
      <div className="form-check epp-vnd-check">
        <TickBox
          id={id}
          checked={value === "Y"}
          onChange={(on) => onChange(name, on ? "Y" : "N")}
          disabled={disabled}
        />
        <label className="form-check-label" htmlFor={id}>
          {label}
        </label>
      </div>
    );
  }

  const head = (
    <label
      className="form-label"
      htmlFor={
        type === "select" || type === "multi" || type === "date" ? undefined : type === "month" ? `${id}-input` : id
      }
    >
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
            onFilterChange={onSearch}
            {...(placeholder ? { placeholder } : {})}
            {...(onAddNew ? { allowAddNew: true, onAddNew } : {})}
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

  if (type === "month") {
    const m = /^(\d{4})-(\d{2})$/.exec(value || "");
    return (
      <>
        {head}
        <Calendar
          inputId={`${id}-input`}
          value={m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : null}
          onChange={(event) => {
            const d = event.value;
            onChange(name, d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : "");
          }}
          view="month"
          dateFormat="M-yy"
          showButtonBar
          disabled={disabled}
          className="w-100"
          inputClassName={`form-control${error ? " is-invalid" : ""}`}
          appendTo={typeof document !== "undefined" ? document.body : undefined}
        />
        {feedback}
      </>
    );
  }

  if (type === "textarea" || type === "formulaArea") {
    return (
      <>
        {head}
        <textarea
          id={id}
          className={`form-control${type === "textarea" ? " epp-ct-upper" : ""}${error ? " is-invalid" : ""}`}
          style={{ height: "auto", minHeight: 70 }}
          rows={3}
          value={value ?? ""}
          onChange={(event) =>
            onChange(name, type === "formulaArea" ? event.target.value.replace(/\r?\n/g, " ") : event.target.value)
          }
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
