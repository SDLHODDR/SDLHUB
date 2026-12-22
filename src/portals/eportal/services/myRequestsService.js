import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* My Requests: { requests, months, periods, generatedOn } for the last `months` months (3, 6 or 12).
   Open requests of the last 12 months are always included. */
export const getMyRequests = (months) =>
  eportalRequest({
    url: EPORTAL_API.MY_REQUESTS.LIST,
    method: "GET",
    params: { months },
  });
