import Login from "../../shared/auth/Login";
import ForgotPassword from "../../shared/auth/ForgotPassword";
import RemoteLogin from "../../shared/auth/RemoteLogin";
import CareersApp from "../../portals/careers/CareersApp";

export const publicRoutes = [
  {
    path: "/login",
    element: Login,
  },
  {
    path: "/forgot-password",
    element: ForgotPassword,
  },
  // The SFM mobile app's Leave link from the old ePortal (login.php?remoteLogin=true&emp_code=...&password=...).
  {
    path: "/login.php",
    element: RemoteLogin,
  },
  {
    path: "/myspace/login.php",
    element: RemoteLogin,
  },
  // Careers (candidate portal): own login and routes, not employee / profile based.
  {
    path: "/careers/*",
    element: CareersApp,
  },
];
