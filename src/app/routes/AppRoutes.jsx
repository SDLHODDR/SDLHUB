import { useContext } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import AuthContext from "../../shared/auth/AuthContext";
import MainLayout from "../../shared/layout/MainLayout";
import ProtectedRoute from "../../shared/auth/ProtectedRoute";
import { routeConfig } from "./routeConfig"; 
import PolicyGuard from "../../shared/auth/PolicyGuard";
import PolicyAcceptance from '../../shared/pages/PolicyAcceptance';
import PolicyLayout from "../../shared/layout/PolicyLayout";

import NotFound from "../../shared/pages/NotFound"; 

const AppRoutes = () => {
  // A logged-in user without EPP access gets Not Found on the /epp pages. Logged out, the
  // routes stay, so an /epp link goes to the login page like any other.
  const { user } = useContext(AuthContext);
  const hideEpp = Boolean(user) && !user.eppAccess;

  return (

    <Routes>

        {/* Public */}
        {routeConfig.public.map((route, index) => (
            <Route
            key={index}
            path={route.path}
            element={<route.element />}
            />
        ))}

        {/* Policy page (NO MainLayout) */}
        <Route
            element={
                <ProtectedRoute>
                    <PolicyLayout />
                </ProtectedRoute>
            }
        >
            <Route
                path="/policy-acceptance"
                element={<PolicyAcceptance />}
            />
        </Route>   

        {/* Application */}
        <Route
            element={
            <ProtectedRoute>
                <PolicyGuard>
                <MainLayout />
                </PolicyGuard>
            </ProtectedRoute>
            }
        >
            {routeConfig.protected
            .filter(r => r.path !== "/policy-acceptance")
            .filter(r => !(hideEpp && /^\/?epp\//.test(r.path)))
            .map((route, index) => (
                <Route
                key={index}
                path={route.path}
                element={<route.element />}
                />
            ))}
        </Route>

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<NotFound />} />

    </Routes>

    )           
   
};

export default AppRoutes;