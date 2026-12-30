/*
 * Guest users: ePortal logins for people outside the company (for example an outside IT vendor),
 * created by IT in Maintenance > Guest Users. They open only the pages of their menu profile that
 * guests can use (user.guestRoutes, from api/config/guest.php GUEST_MODULES); the backend allows
 * only those pages' APIs.
 */
const DEFAULT_GUEST_HOME = "/eportal/helpdesk";

const guestPaths = (user) => (user?.guestRoutes || []).map((route) => `/${String(route).replace(/^\/+/, "")}`);

/* The guest's first page (Helpdesk when they have it). */
export const guestHome = (user) => guestPaths(user)[0] || DEFAULT_GUEST_HOME;

export const isGuestPath = (pathname = "", user) =>
  guestPaths(user).some((path) => pathname === path || pathname.startsWith(`${path}/`));
