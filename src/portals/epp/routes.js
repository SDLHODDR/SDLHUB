import EppDashboard from "./components/dashboard/Dashboard";
import EppScreenPlaceholder from "./pages/EppScreenPlaceholder";
import EppTaskList from "./pages/EppTaskList";

export const eppRoutes = [
  {
    path: "epp/dashboard",
    element: EppDashboard,
  },
  {
    // Every menu screen until its page is built.
    path: "epp/screen/:screenId",
    element: EppScreenPlaceholder,
  },
  {
    // Tasks of one task type: auth | rejected | mine (header tasks popup).
    path: "epp/tasks/:kind/:taskId",
    element: EppTaskList,
  },
];
