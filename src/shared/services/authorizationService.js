import { eportalRequest } from "./request"; // central handler
import { EPORTAL_API } from "../../portals/eportal/config/eportalApiConfig";
import { hrmsRequest } from "./request";
import { HRMS_API } from "../../portals/hrms/config/hrmsApiConfig";

export const fetchAuthorizationData = () =>
  eportalRequest({
    url: EPORTAL_API.AUTHORIZATION.TASKDATA,
    method: "GET",
    dedupe: true,
    fallback: {
      status: false,
      data: [],
    },
  });

export const fetchHRMSAuthorizationData = async () => {
  return hrmsRequest({
    url: HRMS_API.AUTHORIZATION.TASKDATA,
    method: "GET",
  });
};

export const fetchHRMSListAuthorizationData = async (payload = {}, { signal } = {}) => {
  return hrmsRequest({
    url: HRMS_API.AUTHORIZATION.TASKTABLEDATA,
    method: "POST",
    data: payload,
    signal,
  });
}
