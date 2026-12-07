/*
 * A list of tick boxes with "All" (the old Users page's department / payroll / attendance access):
 * value is the array of ticked option values; onChange(name, values).
 */
const AccessChecks = ({ name, label, options, value, onChange, disabled, error }) => {
  const ticked = new Set(value || []);
  const all = options.length > 0 && options.every((o) => ticked.has(o.value));

  const toggle = (optionValue, on) => {
    const next = new Set(ticked);
    if (on) next.add(optionValue);
    else next.delete(optionValue);
    onChange(name, [...next]);
  };

  return (
    <div className="epp-usr-access">
      <div className="epp-usr-access-head">
        <span className="form-label mb-0">{label}</span>
        <label className="form-check mb-0">
          <input
            type="checkbox"
            className="form-check-input"
            checked={all}
            onChange={(event) => onChange(name, event.target.checked ? options.map((o) => o.value) : [])}
            disabled={disabled || !options.length}
          />
          <span className="form-check-label">All</span>
        </label>
        <span className="epp-usr-access-count">
          {ticked.size} of {options.length}
        </span>
      </div>
      <div className={`epp-usr-access-box${error ? " is-invalid" : ""}`}>
        {options.length === 0 && <span className="text-muted">No values.</span>}
        {options.map((o) => (
          <label className="form-check epp-usr-access-item" key={o.value}>
            <input
              type="checkbox"
              className="form-check-input"
              checked={ticked.has(o.value)}
              onChange={(event) => toggle(o.value, event.target.checked)}
              disabled={disabled}
            />
            <span className="form-check-label">{o.label}</span>
          </label>
        ))}
      </div>
      {error && <div className="invalid-feedback d-block">{error}</div>}
    </div>
  );
};

export default AccessChecks;
