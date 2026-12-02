import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

// Dashboard tiles and summaries for the EPP company chosen on entry.
export const getEppDashboard = () =>
  eppRequest({
    url: EPP_API.DASHBOARD.GET,
    method: "GET",
    dedupe: true,
  });
