import { PORTALAPI } from "./apiConfig";
import { eportalRequest } from "./request"; // central handler

/* ---------------------------
   CALENDAR APIs
---------------------------- */

export const getCalendarData = () =>
  eportalRequest({
    url: PORTALAPI.CALENDAR.GET,
    method: "GET",
    dedupe: true,
    fallback: {
      status: false,
      data: [],
    },
  });
