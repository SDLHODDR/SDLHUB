import EppDashboard from "./components/dashboard/Dashboard";
import EppScreen from "./pages/EppScreen";
import EppTaskList from "./pages/EppTaskList";

export const eppRoutes = [
  {
    path: "epp/dashboard",
    element: EppDashboard,
  },
  {
    // Every menu screen: its page when built (pages/eppScreens.js), else "Coming soon".
    path: "epp/screen/:screenId",
    element: EppScreen,
  },
  {
    // Tasks of one task type: auth | rejected | mine (header tasks popup).
    path: "epp/tasks/:kind/:taskId",
    element: EppTaskList,
  },
];
