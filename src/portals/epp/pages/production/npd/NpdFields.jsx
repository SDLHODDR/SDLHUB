import VendorField from "../../vendor/common/VendorField";
import { DateField } from "../../attendance/AttendanceFields";

/*
 * The fields of an NPD form: [name, label, type, options, required, col, { disabled, min, max }] as VendorGrid,
 * with dates kept between min and max (YYYY-MM-DD).
 */
const NpdFields = ({ fields, values, setField, errors, disabled, sizes, idPrefix }) => (
  <div className="row g-3">
    {fields.map(([name, label, type, options, required, col, extra]) => {
      const off = disabled || Boolean(extra?.disabled);
      return (
        <div className={col} key={name}>
          {type === "date" ? (
            <DateField
              label={label}
              required={required}
              value={values[name]}
              onChange={(v) => setField(name, v)}
              error={errors[name]}
              disabled={off}
              minDate={extra?.min}
              maxDate={extra?.max}
            />
          ) : (
            <VendorField
              type={type}
              name={name}
              label={label}
              value={values[name]}
              onChange={setField}
              options={options}
              required={required}
              error={errors[name]}
              disabled={off}
              maxLength={sizes?.[name]}
              idPrefix={idPrefix}
            />
          )}
        </div>
      );
    })}
  </div>
);

export default NpdFields;
