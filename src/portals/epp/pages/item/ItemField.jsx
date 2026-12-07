import VendorField from "../vendor/common/VendorField";
import { cleanNumber } from "./itemConfig";

/*
 * One field of the item screens, with its label and inline error:
 *   num / int   number box (int = digits only), right-aligned, with an optional unit after it
 *   anything else as VendorField (text in capitals, select, check, ...)
 * onChange(name, value).
 */
const ItemField = ({ type = "text", name, label, value, onChange, required, error, disabled, maxLength, unit, idPrefix, ...rest }) => {
  if (type !== "num" && type !== "int") {
    return (
      <VendorField
        type={type}
        idPrefix={idPrefix}
        name={name}
        label={label}
        value={value}
        onChange={onChange}
        required={required}
        error={error}
        disabled={disabled}
        maxLength={maxLength}
        {...rest}
      />
    );
  }

  const id = `${idPrefix}-${name}`;
  const input = (
    <input
      id={id}
      type="text"
      inputMode={type === "int" ? "numeric" : "decimal"}
      className={`form-control text-end${error ? " is-invalid" : ""}`}
      value={value ?? ""}
      onChange={(event) => onChange(name, cleanNumber(event.target.value, type === "int"))}
      maxLength={maxLength || undefined}
      disabled={disabled}
      autoComplete="off"
    />
  );
  return (
    <>
      <label className="form-label" htmlFor={id}>
        {label}
        {required && <span className="text-danger ms-1">*</span>}
      </label>
      {unit ? (
        <div className="epp-item-unit">
          {input}
          <span>{unit}</span>
        </div>
      ) : (
        input
      )}
      {error && <div className="invalid-feedback d-block">{error}</div>}
    </>
  );
};

export default ItemField;
