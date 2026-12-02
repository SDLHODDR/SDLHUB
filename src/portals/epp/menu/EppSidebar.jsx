import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useEppMenu } from "./useEppMenu";
import { useEppSidebarModule } from "./useEppSidebarModule";
import { eppScreenPath } from "./eppMenuData";
import {
  setEppSidebarCollapsed,
  useEppSidebarCollapsed,
} from "./eppModuleStore";
import EppMenuTree from "./EppMenuTree";
import "./eppMenu.css";

/*
 * EPP sidebar (desktop): the menus of the module picked in the module bar. Sits beside
 * the page content and stays in view while the page scrolls. Collapses (☰ in the module
 * bar, or its own button) to a strip of menu icons; clicking an icon opens the sidebar
 * on that menu.
 */
const EppSidebar = () => {
  const { pathname } = useLocation();
  const { modules, loading } = useEppMenu();
  const module = useEppSidebarModule(modules);
  const collapsed = useEppSidebarCollapsed();
  // Menu picked from the icon strip, opened when the sidebar expands.
  const [openMenuId, setOpenMenuId] = useState(null);

  if (!module) {
    return (
      <aside
        className={`epp-sidebar${collapsed ? " collapsed" : ""}`}
        aria-label="EPP menu"
      >
        <div className="epp-sidebar-empty">
          {collapsed
            ? ""
            : loading
              ? "Loading menus..."
              : "No EPP menus available."}
        </div>
      </aside>
    );
  }

  if (collapsed) {
    return (
      <aside className="epp-sidebar collapsed" aria-label="EPP menu">
        <button
          type="button"
          className="epp-sidebar-head"
          onClick={() => setEppSidebarCollapsed(false)}
          title={`${module.name}: expand menu`}
        >
          <i className={module.icon} />
        </button>
        <nav className="epp-sidebar-body">
          {module.menus.map((menu) => {
            const screens =
              menu.type === "R"
                ? menu.groups.flatMap((g) => g.screens)
                : menu.screens;
            const current = screens.some(
              (s) => pathname === eppScreenPath(s.id),
            );
            return (
              <button
                key={menu.id}
                type="button"
                className={`epp-rail-item${current ? " current" : ""}`}
                title={menu.name}
                aria-label={menu.name}
                onClick={() => {
                  setOpenMenuId(menu.id);
                  setEppSidebarCollapsed(false);
                }}
              >
                <i className={menu.icon} />
              </button>
            );
          })}
        </nav>
      </aside>
    );
  }

  return (
    <aside className="epp-sidebar" aria-label="EPP menu">
      <div className="epp-sidebar-head">
        <i className={module.icon} />
        <span>{module.name}</span>
        <button
          type="button"
          className="epp-sidebar-collapse"
          onClick={() => setEppSidebarCollapsed(true)}
          title="Collapse menu"
          aria-label="Collapse menu"
        >
          <i className="ti ti-layout-sidebar-left-collapse" />
        </button>
      </div>
      <nav className="epp-sidebar-body">
        {/* Keyed by module (and the menu picked from the icon strip) so it starts fresh. */}
        <EppMenuTree
          key={`${module.id}-${openMenuId}`}
          module={module}
          openMenuId={openMenuId}
        />
      </nav>
    </aside>
  );
};

export default EppSidebar;
