import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Maintenance > Guest Users (backend: api/eportal/guest/). Dates are "YYYY-MM-DD". */

export const getGuests = ({ signal } = {}) =>
  eportalRequest({ url: EPORTAL_API.GUEST.LIST, method: "POST", data: {}, signal });

export const saveGuest = (guest) =>
  eportalRequest({ url: EPORTAL_API.GUEST.SAVE, method: "POST", data: guest });

export const resetGuestPassword = (code) =>
  eportalRequest({ url: EPORTAL_API.GUEST.RESET_PASSWORD, method: "POST", data: { code } });
