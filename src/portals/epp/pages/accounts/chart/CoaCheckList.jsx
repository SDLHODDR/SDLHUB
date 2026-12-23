import { useMemo, useState } from "react";

/*
 * A ticked list with "All" and a search box (the old page's cost centre / analysis check boxes).
 *   options [{value, label}], value [codes], onChange(codes)
 */
const CoaCheckList = ({ id, title, options, value, onChange, disabled, error }) => {
  const [q, setQ] = useState("");
  const picked = useMemo(() => new Set(value), [value]);
  const shown = useMemo(() => {
    const t = q.trim().toUpperCase();
    return t ? options.filter((o) => o.label.toUpperCase().includes(t)) : options;
  }, [options, q]);
  const allShown = shown.length > 0 && shown.every((o) => picked.has(o.value));

  const toggleAll = (checked) => {
    const next = new Set(picked);
    shown.forEach((o) => (checked ? next.add(o.value) : next.delete(o.value)));
    onChange([...next]);
  };
  const toggle = (code, checked) => {
    const next = new Set(picked);
    if (checked) next.add(code);
    else next.delete(code);
    onChange([...next]);
  };

  return (
    <div className={`epp-coa-checks${error ? " is-invalid" : ""}`}>
      <div className="epp-coa-checks-head">
        <div className="form-check mb-0">
          <input
            id={`${id}-all`}
            type="checkbox"
            className="form-check-input"
            checked={allShown}
            onChange={(e) => toggleAll(e.target.checked)}
            disabled={disabled || !shown.length}
          />
          <label className="form-check-label fw-semibold" htmlFor={`${id}-all`}>
            {title} <span className="text-muted fw-normal">({value.length} of {options.length})</span>
          </label>
        </div>
        <input
          type="search"
          className="form-control form-control-sm epp-coa-checks-search"
          placeholder="Search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={`Search ${title}`}
        />
      </div>
      <div className="epp-coa-checks-body">
        {shown.map((o) => (
          <div className="form-check" key={o.value}>
            <input
              id={`${id}-${o.value}`}
              type="checkbox"
              className="form-check-input"
              checked={picked.has(o.value)}
              onChange={(e) => toggle(o.value, e.target.checked)}
              disabled={disabled}
            />
            <label className="form-check-label" htmlFor={`${id}-${o.value}`}>
              {o.label}
            </label>
          </div>
        ))}
        {!shown.length && <div className="text-muted small p-2">Nothing matches.</div>}
      </div>
      {error && <div className="invalid-feedback d-block">{error}</div>}
    </div>
  );
};

export default CoaCheckList;
