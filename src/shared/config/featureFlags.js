export const TELEGRAM_ENABLED = import.meta.env.VITE_ENABLE_TELEGRAM !== "false";

// HRMS portal: off unless VITE_HRMS_ENABLED=true is set (in .env.local for development, or
// the server's .env.production). When off, the /hrms routes are not registered (they show
// Not Found) and HRMS is not in the portal switcher. The HRMS code stays in the project, so
// it is turned back on by the setting alone.
export const HRMS_ENABLED = import.meta.env.VITE_HRMS_ENABLED === "true";