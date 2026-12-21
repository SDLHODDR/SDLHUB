import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Broadcast messages: admin page (Maintenance > Broadcast Messages) and the employee popup. */

/* { rows, departments, types } */
export const getBroadcastMessages = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BROADCAST_MESSAGES, method: "GET" });

/* Who has clicked "OK, got it": [{ empCode, name, dept, readOn }] */
export const getBroadcastReaders = (id) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BROADCAST_MESSAGES, method: "GET", params: { readers: id } });

/* { id?, title, message, msgType, forAll, deptIds, showFrom, showTo, status, showAgain } */
export const saveBroadcastMessage = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BROADCAST_MESSAGES, method: "POST", data: payload });

/* Unread messages for me, shown today: { stamp, messages }.
   since = the last stamp: { stamp, unchanged: true } when nothing changed (no DB query). */
export const getMyBroadcasts = (since) =>
  eportalRequest({
    url: EPORTAL_API.BROADCAST.MY_MESSAGES,
    method: "GET",
    params: since ? { since } : undefined,
  });

export const markBroadcastRead = (id) =>
  eportalRequest({ url: EPORTAL_API.BROADCAST.MY_MESSAGES, method: "POST", data: { id } });

/* Delete a message nobody has read yet (409 otherwise: close it instead) */
export const deleteBroadcastMessage = (id) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.BROADCAST_MESSAGES, method: "POST", data: { action: "delete", id } });
