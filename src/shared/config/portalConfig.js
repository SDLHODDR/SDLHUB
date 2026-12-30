import { HRMS_ENABLED } from "./featureFlags";

export const PORTALS = {
  eportal: {
    key: "eportal",
    label: "EPORTAL",
    path: "/eportal/dashboard",
    layout: "horizontal",
  },

  epp: {
    key: "epp",
    label: "EPP",
    path: "/epp/dashboard",
    layout: "horizontal-sidebar",
  },
/*
  sfm: {
    key: "sfm",
    label: "SFM",
    path: "/sfm/dashboard",
    layout: "horizontal",
  },*/

  // Not offered in an ePortal-only build (VITE_HRMS_ENABLED=false).
  ...(HRMS_ENABLED
    ? {
        hrms: {
          key: "hrms",
          label: "HRMS",
          path: "/hrms/dashboard",
          layout: "horizontal",
        },
      }
    : {}),
};

// HRMS opens only for the employees listed in the backend (api/config/portalAccess.php).
// Guest users (outside the company) open only the ePortal.
export const canOpenPortal = (portal, user) =>
  user?.isGuest === true ? portal.key === "eportal" : portal.key !== "hrms" || user?.hrmsAccess === true;

export const getPortalFromPath = (pathname) => {
  const portal = pathname.split("/")[1];

  return PORTALS[portal] || PORTALS.eportal;
};
