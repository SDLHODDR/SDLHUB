import "./eppTabs.css";

/*
 * Underlined tabs for EPP screens (the Development Portal look): the label (no icons in EPP
 * tab headings), the active tab in the theme orange. Put it in a `<div className="epp-tabs-row">` on its own row,
 * under the card toolbar (title, picker / filters, Add New).
 *   tabs      [{ key, label, count, disabled }]   (count shows a small chip; an `icon` is ignored)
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
        {t.label}
        {t.count != null && <span className="epp-tab-count">{t.count}</span>}
      </button>
    ))}
  </div>
);

export default EppTabs;
