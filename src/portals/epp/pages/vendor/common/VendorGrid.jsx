import VendorField from "./VendorField";

/** Renders [name, label, type, options, required, col, { disabled, loading, onSearch, placeholder, onAddNew }] fields in a grid. */
const VendorGrid = ({ fields, values, setField, errors, disabled, sizes, idPrefix }) => (
  <div className="row g-3">
    {fields.map(([name, label, type, options, isRequired, col, extra]) => (
      <div className={col || "col-md-4 col-sm-6"} key={name}>
        <VendorField
          type={type}
          name={name}
          label={label}
          value={values[name]}
          onChange={setField}
          options={options}
          required={isRequired}
          error={errors[name]}
          disabled={disabled || extra?.disabled}
          isLoading={extra?.loading}
          maxLength={sizes?.[name]}
          idPrefix={idPrefix}
          onSearch={extra?.onSearch}
          placeholder={extra?.placeholder}
          onAddNew={extra?.onAddNew}
        />
      </div>
    ))}
  </div>
);

export default VendorGrid;
