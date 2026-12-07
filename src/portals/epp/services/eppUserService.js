import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Employee Master > Users: an employee's EPP login and access. */

// { canEdit, users: [{ code, label, status }], options, sizes }
export const getUserSetup = () => eppRequest({ url: EPP_API.USERS.SETUP, method: "GET" });

// { code, isNew, name, status, basic: { EMP_CODE, CODE, PASSWD_FREQ, STATUS, sites, profiles, depts, payroll, attendance, fy } }
export const getUser = (code) => eppRequest({ url: EPP_API.USERS.GET, method: "GET", params: { code } });

// Returns the user, reloaded.
export const saveUser = (code, row) => eppRequest({ url: EPP_API.USERS.SAVE, method: "POST", data: { code, row } });
