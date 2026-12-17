import { useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AuthContext from "../auth/AuthContext";
import {
  PORTALS,
  canOpenPortal,
  getPortalFromPath,
} from "../config/portalConfig";

import {
  notifyError,
} from "../services/alertService";

import { getHRMSConfigs } from "../../portals/hrms/services/orgonogramService";

// Store the user's HRMS company / department / division scope (read by the
// Organogram page). Runs whenever a tab enters HRMS, so a portal opened in a
// new tab gets it too, not only one switched to by a click.
const loadHRMSPortalConfigs = async () => {
  try {
    const res = await getHRMSConfigs();
    if (res?.status) {
      const { COMP_ID_STR, DEPT_ID_STR, DIVISION_ID_STR } = res.data;
      localStorage.setItem("user-hrms-config", JSON.stringify({
        COMP_ID: COMP_ID_STR,
        DEPT_ID: DEPT_ID_STR,
        DIVISION_ID: DIVISION_ID_STR,
      }));
    }
  } catch (error) {
    console.error("Load HRMS configs error:", error);
    notifyError(error?.message || "Unable to load HRMS Configs.");
  }
};

const PORTAL_ICONS = {
  eportal: "ti ti-user-circle",
  epp: "ti ti-building-store",
  sfm: "ti ti-chart-bar",
};
const portalIcon = (key) => PORTAL_ICONS[key] || "ti ti-users";

const isPlainLeftClick = (event) =>
  event.button === 0 &&
  !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;

// compact: the copy shown in the header on narrow screens (below 992px), where the
// full navbar is hidden. It skips the config load; the full switcher stays mounted.
const PortalSwitcher = ({ compact = false }) => {

  const location = useLocation();
  const { user } = useContext(AuthContext);
  const activePortal = getPortalFromPath(location.pathname);

  // The dropdown: closes on a pick, a click outside it and Escape.
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!compact && activePortal.key === "hrms") {
      loadHRMSPortalConfigs();
    }
  }, [compact, activePortal.key]);

  return (
    <div className={`portal-switcher${compact ? " portal-switcher-compact" : ""}`} ref={boxRef}>

      {/* The portal open now; click to pick another. */}
      <button
        type="button"
        className={`portal-toggle${open ? " open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Switch portal"
      >
        <i className={portalIcon(activePortal.key)} />
        <span>{activePortal.label}</span>
        <i className="ti ti-chevron-down portal-caret" />
      </button>

      {open && (
        <div className="portal-menu" role="menu">
          {Object.values(PORTALS).filter((portal) => canOpenPortal(portal, user)).map((portal) => (

            // A real link, so Ctrl/Cmd-click, middle-click and right-click
            // "Open in new tab" work.
            <Link
              key={portal.key}
              to={portal.path}
              role="menuitem"
              title={portal.label}
              className={`portal-item ${
                activePortal.key === portal.key
                  ? "active"
                  : ""
              }`}
              onClick={(event) => {
                if (!isPlainLeftClick(event)) return;
                setOpen(false);
                // A plain click on the portal already open does nothing (as before).
                if (portal.key === activePortal.key) {
                  event.preventDefault();
                }
              }}
            >
              <i className={portalIcon(portal.key)} />
              <span>{portal.label}</span>
              {activePortal.key === portal.key && <i className="ti ti-check portal-check" />}
            </Link>

          ))}
        </div>
      )}


    </div>
  );
};

export default PortalSwitcher;
