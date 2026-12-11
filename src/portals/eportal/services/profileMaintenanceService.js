import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* ---------------- GET PROFILES ---------------- */

export const getProfiles = () =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.GET_PROFILES,
    method: "GET",
    dedupe: true,
    fallback: {
      status: false,
      data: [],
    },
  });

/* ---------------- GET PROFILE ACCESS ---------------- */

// section: "menu" | "task" | "dash" fetches only that tab's data; omit it for all three.
export const getProfileAccess = (profileId, section) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.GET_PROFILE_ACCESS,
    method: "GET",
    dedupe: true,
    params: section ? { profile: profileId, section } : { profile: profileId },
    fallback: {
      status: false,
      menu: [],
      task: [],
      dash: [],
    },
  });

/* ---------------- SAVE MENU ---------------- */

export const saveMenu = (payload) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.SAVE_MENU,
    method: "POST",
    dedupe: true,
    data: payload,
  });

/* ---------------- SAVE TASK ---------------- */

export const saveTask = (payload) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.SAVE_TASK,
    method: "POST",
    dedupe: true,
    data: payload,
  });

/* ---------------- SAVE DASH ---------------- */

export const saveDash = (payload) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.SAVE_DASH,
    method: "POST",
    dedupe: true,
    data: payload,
  });

/* ---------------- GET PROFILE USERS ---------------- */

export const getProfileUsers = (profileId) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.GET_PROFILE_USERS,
    method: "GET",
    dedupe: true,
    params: { profileId },
    fallback: {
      status: false,
      data: [],
    },
  });

/* ---------------- ADD PROFILE ---------------- */

export const addProfile = (payload) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.ADD_PROFILE,
    method: "POST",
    dedupe: true,
    data: payload,
  });
/* ---------------- PROFILE USERS: ADD / REMOVE ---------------- */

// Active employees who are not yet in the profile (for the "Add Employees" picker).
export const getProfileUserCandidates = (profileId) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.PROFILE_USERS,
    method: "GET",
    params: { profileId },
    fallback: { status: false, data: [] },
  });

export const addProfileUsers = (profileId, empCodes) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.PROFILE_USERS,
    method: "POST",
    data: { action: "add", profileId, empCodes },
  });

export const removeProfileUser = (profileId, empCode) =>
  eportalRequest({
    url: EPORTAL_API.PROFILE_MAINTENANCE.PROFILE_USERS,
    method: "POST",
    data: { action: "remove", profileId, empCode },
  });
