import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Header quick search: { results: [{ empCode, empName, designation, department, extension, email, manager }], more } */
export const searchEmployees = (q, signal) =>
  eportalRequest({
    url: EPORTAL_API.DIRECTORY.SEARCH,
    method: "GET",
    params: { q },
    signal,
  });
