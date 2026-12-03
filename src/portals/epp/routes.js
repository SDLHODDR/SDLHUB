<<<<<<< Updated upstream
import EppDashboard from "./components/dashboard/Dashboard";
import EppScreenPlaceholder from "./pages/EppScreenPlaceholder";
import EppTaskList from "./pages/EppTaskList";
=======
<<<<<<< Updated upstream
/*import EppDashboard from "../portals/epp/components/dashboard/Dashboard";
import Enquiry from "../portals/epp/components/enquiry/Enquiry";
=======
import EppDashboard from "./components/dashboard/Dashboard";
import EppScreen from "./pages/EppScreen";
import EppTaskList from "./pages/EppTaskList";
>>>>>>> Stashed changes
>>>>>>> Stashed changes

export const eppRoutes = [
  {
    path: "epp/dashboard",
    element: EppDashboard,
  },
  {
<<<<<<< Updated upstream
    // Every menu screen until its page is built.
    path: "epp/screen/:screenId",
    element: EppScreenPlaceholder,
=======
<<<<<<< Updated upstream
    path: "epp/enquiry",
    element: Enquiry,
=======
    // Every menu screen: its page when built (pages/eppScreens.js), else "Coming soon".
    path: "epp/screen/:screenId",
    element: EppScreen,
>>>>>>> Stashed changes
  },
  {
    // Tasks of one task type: auth | rejected | mine (header tasks popup).
    path: "epp/tasks/:kind/:taskId",
    element: EppTaskList,
<<<<<<< Updated upstream
=======
>>>>>>> Stashed changes
>>>>>>> Stashed changes
  },
];
