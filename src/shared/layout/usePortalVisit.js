import { useEffect } from "react";
import { request } from "../services/request";

// Portals whose opening is written to the login log (api/portalVisit.php).
const TRACKED = new Set(["eportal", "epp", "sfm", "hrms"]);

/*
 * Tells the server which portal the user is in, when it changes (after login, and on each
 * switch with the portal switcher), for the time spent per portal in the User Login Report.
 * The server writes a row only when the portal is different from the last one in this
 * session, so reloads and moves inside a portal cost one small request and no row.
 * Never shows an error: the page must not depend on it.
 */
const usePortalVisit = (portalKey) => {
  useEffect(() => {
    if (!TRACKED.has(portalKey)) return;
    request({ url: "/portalVisit.php", method: "POST", data: { portal: portalKey } }).catch(() => {});
  }, [portalKey]);
};

export default usePortalVisit;
