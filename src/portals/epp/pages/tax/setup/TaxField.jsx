import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLReactMultiSelect from "../../../../../shared/components/form/SDLReactMultiSelect";
import VendorField from "../../vendor/common/VendorField";

/*
 * One field of the tax set-up forms (types: see taxSetupConfig.js). Plain fields use the
 * Customer screen's VendorField; "group" (pick or type a tax group) and "multi" are here.
 * onChange(name, value): value is a string, or an array for "multi".
 */
const TaxField = ({ type, name, label, value, onChange, options = [], required, error, disabled, maxLength, isLoading }) => {
  const head = (
    <label className="form-label">
      {label}
      {required && <span className="text-danger ms-1">*</span>}
    </label>
  );
  const feedback = error && <div className="invalid-feedback d-block">{error}</div>;

  if (type === "multi") {
    return (
      <>
        {head}
        <SDLReactMultiSelect
          value={Array.isArray(value) ? value : []}
          options={options}
          onChange={(next) => onChange(name, next)}
          isDisabled={disabled}
          hasError={Boolean(error)}
        />
        {feedback}
      </>
    );
  }

  if (type === "group") {
    // A typed group that isn't in the list yet is shown as an option of its own.
    const list = value && !options.some((o) => o.value === value) ? [...options, { value, label: value }] : options;
    return (
      <>
        {head}
        <SDLReactSelect
          value={value}
          options={list}
          onChange={(next) => onChange(name, next || "")}
          allowAddNew
          onAddNew={async (text) => {
            const code = String(text).trim().toUpperCase().slice(0, maxLength || 5);
            return code ? { value: code, label: code } : null;
          }}
          isDisabled={disabled}
          hasError={Boolean(error)}
          placeholder="Select or type a new group"
        />
        {feedback}
      </>
    );
  }

  const numeric = type === "num" || type === "int";
  return (
    <VendorField
      idPrefix="epp-tax"
      type={type === "key" ? "text" : numeric ? "number" : type}
      name={name}
      label={label}
      value={value}
      onChange={(field, raw) => {
        if (!numeric) return onChange(field, raw);
        // Digits only (and one decimal point for "num").
        let next = String(raw).replace(type === "int" ? /\D/g : /[^\d.]/g, "");
        if (type === "num") next = next.replace(/^(\d*\.)(.*)$/, (_m, a, b) => a + b.replace(/\./g, ""));
        return onChange(field, next);
      }}
      options={options}
      required={required}
      error={error}
      disabled={disabled}
      maxLength={maxLength}
      isLoading={isLoading}
    />
  );
};

export default TaxField;
