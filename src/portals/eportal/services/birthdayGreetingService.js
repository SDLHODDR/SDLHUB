import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Birthday greeting: admin page (Maintenance > Birthday Greetings) and the employee popup. */

/* { rows, today: { inUse, people }, default } */
export const getBirthdayGreetings = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BIRTHDAY_GREETINGS, method: "GET" });

/* { id?, title, message, signedBy, showFrom, showTo, status } */
export const saveBirthdayGreeting = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BIRTHDAY_GREETINGS, method: "POST", data: payload });

/* My greeting today, or null (not my birthday / already thanked) */
export const getMyBirthdayGreeting = () =>
  eportalRequest({ url: EPORTAL_API.BIRTHDAY.MY_GREETING, method: "GET" });

export const thankBirthdayGreeting = () =>
  eportalRequest({ url: EPORTAL_API.BIRTHDAY.MY_GREETING, method: "POST", data: {} });

/* Delete a greeting nobody has thanked on yet (409 otherwise: close it instead) */
export const deleteBirthdayGreeting = (id) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BIRTHDAY_GREETINGS, method: "POST", data: { action: "delete", id } });
