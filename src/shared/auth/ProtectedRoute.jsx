import { useContext } from "react";
import { Navigate, useLocation } from "react-router-dom";
import AuthContext from "./AuthContext";
import { canOpenPortal, getPortalFromPath } from "../config/portalConfig";
import { guestHome, isGuestPath } from "../config/guestAccess";

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useContext(AuthContext);
  const { pathname } = useLocation();

  if (loading) return <div>Checking session...</div>;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Guest users: only the pages of their menu profile that guests can use.
  if (user.isGuest) {
    if (isGuestPath(pathname, user)) return children;
    if (!user.guestRoutes?.length) {
      return <div className="p-4">No pages are given to your guest login yet. Please contact IT.</div>;
    }
    return <Navigate to={guestHome(user)} replace />;
  }

  // A typed or saved link to a portal the user may not open.
  if (!canOpenPortal(getPortalFromPath(pathname), user)) {
    return <Navigate to="/eportal/dashboard" replace />;
  }

  return children;
};

export default ProtectedRoute;
