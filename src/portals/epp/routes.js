import EppDashboard from "./components/dashboard/Dashboard";
import EppScreen, { EppScreenRedirect } from "./pages/EppScreen";
import EppTaskList from "./pages/EppTaskList";
import EppTaskOpen from "./pages/tasks/EppTaskOpen";

export const eppRoutes = [
  {
    path: "epp/dashboard",
    element: EppDashboard,
  },
  {
    // Old links by screen id: moved to the screen's name path below.
    path: "epp/screen/:screenId",
    element: EppScreenRedirect,
  },
  {
    // Every menu screen, by name (/epp/system/masters/target-capturing): its page when built
    // (pages/eppScreens.js), else "Coming soon".
    path: "epp/:moduleSlug/:menuSlug/:screenSlug",
    element: EppScreen,
  },
  {
    // Tasks of one task type: auth | rejected | mine (header tasks popup).
    path: "epp/tasks/:kind/:taskId",
    element: EppTaskList,
  },
  {
    // One task (BCS_USER_TASKS.ID) opened from the list: its screen with Authorize / Reject.
    path: "epp/task/:id",
    element: EppTaskOpen,
  },
];
