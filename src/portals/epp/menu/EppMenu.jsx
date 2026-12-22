import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useEppMenu } from "./useEppMenu";
import { useEppSidebarModule } from "./useEppSidebarModule";
import { EPP_HOME, eppScreenPath, flattenEppMenu } from "./eppMenuData";
import {
  setEppSidebarCollapsed,
  setSelectedEppModule,
  useEppSidebarCollapsed,
} from "./eppModuleStore";
import EppMenuTree from "./EppMenuTree";
import { setPortalMenuTrail } from "../../../shared/components/breadcrumbMenuStore";
import "./eppMenu.css";
import "../components/common/eppCompact.css";

const closeMobileDrawer = () => {
  document.querySelector(".main-wrapper")?.classList.remove("slide-nav");
  document.querySelector(".sidebar-overlay")?.classList.remove("opened");
  document.documentElement.classList.remove("menu-opened");
};

/*
 * EPP top menu. Desktop: the module bar (Dashboard + modules); picking a module shows its
 * menus in the sidebar (EppSidebar, beside the page content). Phone / tablet: the header's
 * menu button opens a drawer with every module's menus.
 */
const EppMenu = () => {
  const { pathname } = useLocation();
  const { modules } = useEppMenu();
  const sidebarModule = useEppSidebarModule(modules);
  const sidebarCollapsed = useEppSidebarCollapsed();
  // Drawer: the expanded module ("" = none); defaults to the sidebar's module.
  const [mobileModule, setMobileModule] = useState(null);

  // Breadcrumbs (Home / Module / Menu / Screen) for the screen pages.
  useEffect(() => {
    setPortalMenuTrail(
      "epp",
      flattenEppMenu(modules).map(({ screen, module, menu }) => ({
        path: eppScreenPath(screen),
        main: `${module.name} / ${menu.name}`,
        sub: screen.name,
      })),
    );
  }, [modules]);

  const isHome = pathname === EPP_HOME;
  const drawerModuleId = mobileModule ?? sidebarModule?.id;

  return (
    <>
      {/* PHONE / TABLET DRAWER */}
      <div className="sidebar epp-mobile-sidebar" id="sidebar">
        <div className="sidebar-inner slimscroll">
          <div className="sidebar-menu epp-mobile-menu">
            <Link
              to={EPP_HOME}
              className={`epp-m-link${isHome ? " active" : ""}`}
              onClick={closeMobileDrawer}
            >
              <i className="ti ti-dashboard" />
              <span>Dashboard</span>
            </Link>
            {modules.map((module) => {
              const open = drawerModuleId === module.id;
              return (
                <div key={module.id}>
                  <button
                    type="button"
                    className={`epp-m-link${open ? " active" : ""}`}
                    onClick={() => setMobileModule(open ? "" : module.id)}
                    aria-expanded={open}
                  >
                    <i className={module.icon} />
                    <span>{module.name}</span>
                    <i
                      className={`ti ti-chevron-${open ? "up" : "down"} epp-m-arrow`}
                    />
                  </button>
                  {open && (
                    <div className="epp-m-tree">
                      <EppMenuTree
                        module={module}
                        onNavigate={closeMobileDrawer}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* DESKTOP MODULE BAR (in the template's fixed horizontal-menu strip, as ePortal) */}
      <div
        className="sidebar sidebar-horizontal epp-horizontal"
        id="horizontal-menu"
      >
        <div className="epp-menubar">
          <ul className="epp-modules">
            <li>
              {/* Collapses / expands the sidebar, as the old EPP's menu button. */}
              <button
                type="button"
                className="epp-module epp-sidebar-toggle"
                onClick={() => setEppSidebarCollapsed(!sidebarCollapsed)}
                title={sidebarCollapsed ? "Expand menu" : "Collapse menu"}
                aria-label={sidebarCollapsed ? "Expand menu" : "Collapse menu"}
                aria-pressed={!sidebarCollapsed}
              >
                <i className="ti ti-menu-2" />
              </button>
            </li>
            <li>
              <Link
                to={EPP_HOME}
                className={`epp-module${isHome ? " active" : ""}`}
              >
                <i className="ti ti-dashboard" />
                <span>Dashboard</span>
              </Link>
            </li>
            {modules.map((module) => (
              <li key={module.id}>
                <button
                  type="button"
                  className={`epp-module${sidebarModule?.id === module.id ? " selected" : ""}`}
                  onClick={() => setSelectedEppModule(module.id)}
                  aria-pressed={sidebarModule?.id === module.id}
                >
                  <i className={module.icon} />
                  <span>{module.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="sidebar-overlay" onClick={closeMobileDrawer} />
    </>
  );
};

export default EppMenu;
