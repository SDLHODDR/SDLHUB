import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  PORTALS,
  getPortalFromPath,
} from "../config/portalConfig";

import {
  notifyError,
} from "../services/alertService";

import { getHRMSConfigs } from "../../portals/hrms/services/orgonogramService";
import EppEntryModal from "../../portals/epp/components/EppEntryModal";
import { getEppContext } from "../../portals/epp/services/eppContextService";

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

const isPlainLeftClick = (event) =>
  event.button === 0 &&
  !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;

// compact: the copy shown in the header on narrow screens (below 992px), where the
// full navbar is hidden. It skips the config load; the full switcher stays mounted.
const PortalSwitcher = ({ compact = false }) => {

  const location = useLocation();
  const navigate = useNavigate();
  const activePortal = getPortalFromPath(location.pathname);

  // EPP asks for the year and company the first time it is opened in a login (as the old
  // EPP login did); the choice stays in the server session until logout, so later
  // switches go straight in.
  const [showEppEntry, setShowEppEntry] = useState(false);
  const [checkingEpp, setCheckingEpp] = useState(false);

  const openEpp = async () => {
    if (checkingEpp) return;
    setCheckingEpp(true);
    try {
      const res = await getEppContext();
      if (res?.status && res.data?.context) navigate(PORTALS.epp.path);
      else setShowEppEntry(true);
    } catch {
      setShowEppEntry(true);
    } finally {
      setCheckingEpp(false);
    }
  };

  useEffect(() => {
    if (!compact && activePortal.key === "hrms") {
      loadHRMSPortalConfigs();
    }
  }, [compact, activePortal.key]);

  return (
    <div className={`portal-switcher${compact ? " portal-switcher-compact" : ""}`}>

      {Object.values(PORTALS).map((portal) => (

        // A real link, so Ctrl/Cmd-click, middle-click and right-click
        // "Open in new tab" work.
        <Link
          key={portal.key}
          to={portal.path}
          title={portal.label}
          className={`portal-item ${
            activePortal.key === portal.key
              ? "active"
              : ""
          }`}
          onClick={(event) => {
            // A plain click on the portal already open does nothing (as before).
            if (!isPlainLeftClick(event)) return;
            if (portal.key === activePortal.key) {
              event.preventDefault();
            } else if (portal.key === "epp") {
              event.preventDefault();
            } else if (portal.key === "epp") {
              event.preventDefault();
              openEpp();
            }
          }}
        >

          <i
            className={
              portal.key === "eportal"
                ? "ti ti-user-circle"
                : portal.key === "epp"
                ? "ti ti-building-store"
                : portal.key === "sfm"
                ? "ti ti-chart-bar"
                : "ti ti-users"
            }
          />

          <span>{portal.label}</span>

        </Link>

      ))}

      {showEppEntry && (
        <EppEntryModal
          onSuccess={() => {
            setShowEppEntry(false);
            navigate(PORTALS.epp.path);
          }}
          onClose={() => setShowEppEntry(false)}
        />
      )}

    </div>
  );
};

export default PortalSwitcher;
