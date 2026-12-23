import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Birthday and work anniversary greetings: admin page (Maintenance > Birthday & Anniversary
   Greetings) and the employee popup. Kinds: B = Birthday, W = Work anniversary. */

/* { rows, today: { B: { inUse, people }, W: {...} }, defaults: { B, W } } */
export const getBirthdayGreetings = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BIRTHDAY_GREETINGS, method: "GET" });

/* { id?, greetingType, title, message, signedBy, showFrom, showTo, status } */
export const saveBirthdayGreeting = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BIRTHDAY_GREETINGS, method: "POST", data: payload });

/* My greetings today, not yet thanked: { greetings: [{ type, title, message, ... }] } */
export const getMyBirthdayGreeting = () =>
  eportalRequest({ url: EPORTAL_API.BIRTHDAY.MY_GREETING, method: "GET" });

/* type: B | W */
export const thankBirthdayGreeting = (type = "B") =>
  eportalRequest({ url: EPORTAL_API.BIRTHDAY.MY_GREETING, method: "POST", data: { type } });

/* Delete a greeting nobody has thanked on yet (409 otherwise: close it instead) */
export const deleteBirthdayGreeting = (id) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BIRTHDAY_GREETINGS, method: "POST", data: { action: "delete", id } });
