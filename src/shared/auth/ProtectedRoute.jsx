import { useContext } from "react";
import { Navigate, useLocation } from "react-router-dom";
import AuthContext from "./AuthContext";
import { canOpenPortal, getPortalFromPath } from "../config/portalConfig";

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useContext(AuthContext);
  const { pathname } = useLocation();

  if (loading) return <div>Checking session...</div>;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // A typed or saved link to a portal the user may not open.
  if (!canOpenPortal(getPortalFromPath(pathname), user)) {
    return <Navigate to="/eportal/dashboard" replace />;
  }

  return children;
};

export default ProtectedRoute;
