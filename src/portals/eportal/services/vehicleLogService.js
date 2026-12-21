import { eportalRequest } from "../../../shared/services/request";
import { downloadFile } from "../../../shared/services/downloadFile";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Reports > Vehicle Log Summary (read only). */

/* { cars: [{ value, label, active }], jumpKmPerDay } */
export const getVehicleLogOptions = () =>
  eportalRequest({
    url: EPORTAL_API.LOGS.VEHICLE_LOG_SUMMARY,
    method: "GET",
    params: { options: 1 },
  });

/* filters: { from, to (YYYY-MM-DD), car ("" = all), jump (km per day) } */
export const getVehicleLogSummary = (filters, signal) =>
  eportalRequest({
    url: EPORTAL_API.LOGS.VEHICLE_LOG_SUMMARY,
    method: "GET",
    params: filters,
    signal,
  });

export const exportVehicleLogSummary = async (filters) => {
  const response = await eportalRequest({
    url: EPORTAL_API.LOGS.VEHICLE_LOG_SUMMARY,
    method: "GET",
    params: { ...filters, export: 1 },
    responseType: "blob",
  });
  downloadFile(response, `Vehicle_Log_Summary_${filters.from}_to_${filters.to}.xlsx`);
};
