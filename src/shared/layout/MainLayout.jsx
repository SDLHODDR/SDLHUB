import { useLocation, Outlet } from "react-router-dom";
import { useContext, useEffect } from "react";
import AuthContext from "../auth/AuthContext";

import HeaderTop from "./HeaderTop";
import Footer from "./Footer";
import RouteLoader from "./RouteLoader";
import ErrorBoundary from "../components/ErrorBoundary";

import EportalMenu from "../../portals/eportal/components/horizontal-menu/HorizontalMenu";
import EportalTableTooltip from "../../portals/eportal/components/TableTooltip";
import BroadcastPopup from "../../portals/eportal/components/broadcast/BroadcastPopup";
import BirthdayGreetingPopup from "../../portals/eportal/components/birthday/BirthdayGreetingPopup";
import NewYearGreeting from "../../portals/eportal/components/newYear/NewYearGreeting";
import HrmsMenu from "../../portals/hrms/components/horizontal-menu/HorizontalMenu";
import EppMenu from "../../portals/epp/menu/EppMenu";
import EppSidebar from "../../portals/epp/menu/EppSidebar";

import { getPortalFromPath } from "../config/portalConfig";

const MainLayout = () => {
  // Guest users (outside the company) don't get the company's broadcasts or birthday popups.
  const isGuest = useContext(AuthContext)?.user?.isGuest === true;
  const location = useLocation();

  const portal = getPortalFromPath(location.pathname);

  const isPolicyPage =
    location.pathname === "/policy-acceptance";

  /*
  |--------------------------------------------------------------------------
  | PORTAL-SPECIFIC LAYOUT
  |--------------------------------------------------------------------------
  */

  useEffect(() => {
    const body = document.body;
    const html = document.documentElement;

    // Remove previous portal layout classes
    body.classList.remove(
      "menu-horizontal",
      "eportal-layout",
      "epp-layout",
      "sfm-layout",
      "hrms-layout",
      "policy-layout"
    );

    html.removeAttribute("data-layout");

    /*
    |--------------------------------------------------------------------------
    | PORTAL LAYOUT
    |--------------------------------------------------------------------------
    */

    switch (portal.key) {
      case "eportal":
        body.classList.add(
          "menu-horizontal",
          "eportal-layout"
        );

        html.setAttribute(
          "data-layout",
          "horizontal"
        );
        break;

      case "epp":
        // Same header and compact page styles as ePortal.
        body.classList.add(
          "menu-horizontal",
          "eportal-layout",
          "epp-layout"
        );

        html.setAttribute(
          "data-layout",
          "horizontal"
        );
        break;

      case "sfm":
        body.classList.add(
          "menu-horizontal",
          "sfm-layout"
        );

        html.setAttribute(
          "data-layout",
          "horizontal"
        );
        break;

      case "hrms":
        body.classList.add(
          "menu-horizontal",
          "hrms-layout"
        );

        html.setAttribute(
          "data-layout",
          "horizontal"
        );
        break;

      default:
        break;
    }

    /*
    |--------------------------------------------------------------------------
    | POLICY PAGE
    |--------------------------------------------------------------------------
    */

    if (isPolicyPage) {
      body.classList.add("policy-layout");
    }

    /*
    |--------------------------------------------------------------------------
    | CLEANUP
    |--------------------------------------------------------------------------
    */

    return () => {
      body.classList.remove(
        "menu-horizontal",
        "eportal-layout",
        "epp-layout",
        "sfm-layout",
        "hrms-layout",
        "policy-layout"
      );

      html.removeAttribute("data-layout");
    };
  }, [portal.key, isPolicyPage]);

  /*
  |--------------------------------------------------------------------------
  | RENDER
  |--------------------------------------------------------------------------
  */

  const pageContent = (
    // position: relative so the route loader covers only this area
    <div className="content" style={{ position: "relative" }}>
      <RouteLoader />
      {/* A page that crashes shows a message here; header and menu keep working.
          Keyed by path so opening another page clears the error. */}
      <ErrorBoundary key={location.pathname}>
        <Outlet />
      </ErrorBoundary>
    </div>
  );

  return (
    <div className="main-wrapper">

      {/* =========================================================
          TOP HEADER
      ========================================================= */}

      <HeaderTop />

      {/* =========================================================
          PORTAL MENU
      ========================================================= */}

      {portal.key === "eportal" && (
        <>
          <EportalMenu />
          <EportalTableTooltip />
          {/* Admin broadcast messages, once per login / reload (not on the policy page) */}
          {!isPolicyPage && !isGuest && <BroadcastPopup />}
          {/* "Happy Birthday" on the employee's birthday (shown above the broadcasts) */}
          {!isPolicyPage && <BirthdayGreetingPopup />}
          {/* "Happy New Year" on the greeting day; its button on the dashboard */}
          {!isPolicyPage && <NewYearGreeting />}
          {!isPolicyPage && !isGuest && <BirthdayGreetingPopup />}
        </>
      )}

      {portal.key === "hrms" && (
        <HrmsMenu />
      )}

      {portal.key === "epp" && <EppMenu />}

      {/* =========================================================
          PAGE CONTENT
      ========================================================= */}

      <div className="page-wrapper">
        {portal.key === "epp" ? (
          // EPP: its module's menus in a sidebar beside the content.
          <div className="epp-shell">
            <EppSidebar />
            {pageContent}
          </div>
        ) : (
          pageContent
        )}
      </div>

      {/* =========================================================
          FOOTER
      ========================================================= */}

      <Footer />

    </div>
  );
};

export default MainLayout;