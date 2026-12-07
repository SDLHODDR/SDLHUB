import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Employee Master > User Profiles: a profile's screens, tasks, dashboard, masters and users. */

// { canEdit, profiles: [{ code, label }], catalog: { menu, task, dash, masters, codes }, sizes }
export const getProfileSetup = () => eppRequest({ url: EPP_API.USER_PROFILES.SETUP, method: "GET" });

// { code, status, basic: { PROFILE_DESC, PROFILE_DETAIL }, menu, task, dash, masters, codes: [ids], users }
export const getProfile = (code) => eppRequest({ url: EPP_API.USER_PROFILES.GET, method: "GET", params: { code } });

// section basic | menu | task | dash | masters; code "" = new (basic). Returns { profile, profiles }.
export const saveProfile = (section, code, row) =>
  eppRequest({ url: EPP_API.USER_PROFILES.SAVE, method: "POST", data: { section, code, row } });

// Returns { profile }.
export const removeProfileUser = (code, userCode) =>
  eppRequest({ url: EPP_API.USER_PROFILES.REMOVE_USER, method: "POST", data: { code, userCode } });
