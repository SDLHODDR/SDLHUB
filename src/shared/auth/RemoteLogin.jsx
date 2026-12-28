import { useEffect } from "react";
import { PORTALAPI } from "../services/apiConfig";

/*
 * The SFM mobile app's Leave link, kept from the old ePortal:
 *   /login.php?remoteLogin=true&emp_code=...&password=...   (also /myspace/login.php)
 * Hands the same query to the backend (remoteLogin.php), which logs the user in and opens the Leave page, or
 * opens the login page when the link isn't valid. A full page load, so the session cookie is set before the app starts.
 */
const RemoteLogin = () => {
  useEffect(() => {
    const base = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
    window.location.replace(`${base}${PORTALAPI.AUTH.REMOTE_LOGIN}${window.location.search}`);
  }, []);

  return <div className="text-center text-muted py-5">Opening the ePortal...</div>;
};

export default RemoteLogin;
