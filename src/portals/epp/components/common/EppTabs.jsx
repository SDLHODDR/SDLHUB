import "./eppTabs.css";

/*
 * Underlined tabs for EPP screens (the Development Portal look): icon + label, the active
 * tab in the theme orange. Put it in a `<div className="epp-tabs-row">` on its own row,
 * under the card toolbar (title, picker / filters, Add New).
 *   tabs      [{ key, label, icon, count, disabled }]   (count shows a small chip)
 *   active    key of the open tab; onChange(key)
 */
const EppTabs = ({ tabs, active, onChange }) => (
  <div className="epp-tabs" role="tablist">
    {tabs.map((t) => (
      <button
        key={t.key}
        type="button"
        role="tab"
        aria-selected={active === t.key}
        className={`epp-tab${active === t.key ? " active" : ""}`}
        onClick={() => onChange(t.key)}
        disabled={t.disabled}
      >
        {t.icon && <i className={t.icon} />}
        {t.label}
        {t.count != null && <span className="epp-tab-count">{t.count}</span>}
      </button>
    ))}
  </div>
);

export default EppTabs;
