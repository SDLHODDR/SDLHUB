import Login from "../../shared/auth/Login";
import ForgotPassword from "../../shared/auth/ForgotPassword";
import CareersApp from "../../portals/careers/CareersApp";
import StandeeBoard from "../../portals/eportal/components/standee/StandeeBoard";

export const publicRoutes = [
  {
    path: "/login",
    element: Login,
  },
  {
    path: "/forgot-password",
    element: ForgotPassword,
  },
  // Careers (candidate portal): own login and routes, not employee / profile based.
  {
    path: "/careers/*",
    element: CareersApp,
  },
  // Reception board: no login. The old ePortal's address, which the screen opens.
  {
    path: "/myspace/standee.php",
    element: StandeeBoard,
  },
];
