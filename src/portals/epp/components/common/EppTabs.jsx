import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import "./eppTabs.css";

/*
 * EPP screen tabs: the shared SDL tabs (as in HRMS / E-Portal), the open tab's content in their frame.
 * Labels only (no icons in EPP tab headings).
 *   tabs      [{ key, label, count, disabled }]   (count shows a small chip; an `icon` is ignored)
 *   active    key of the open tab; onChange(key)
 *   children  the open tab's content
 */
const EppTabs = ({ tabs, active, onChange, children }) => (
  <div className="epp-tabs-wrap">
    <SDLTabsComponent
      tabs={tabs.map((t) => ({
        key: t.key,
        disabled: t.disabled,
        label:
          t.count != null ? (
            <>
              {t.label}
              <span className="epp-tab-count">{t.count}</span>
            </>
          ) : (
            t.label
          ),
      }))}
      selectedTab={active}
      onTabChange={onChange}
    >
      {children}
    </SDLTabsComponent>
  </div>
);

export default EppTabs;
