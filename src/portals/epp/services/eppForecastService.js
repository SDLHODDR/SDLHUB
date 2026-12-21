import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > Sales Forecast (old salesforecast.php, task "sf"). */

const F = EPP_API.SALES_FORECAST;

// { canEdit, site, list, months, periods, series, forecast|null, items }
export const getForecast = (id = "", fromTask = false) =>
  eppRequest({ url: F.GET, method: "GET", params: { ...(id ? { id } : {}), ...(fromTask ? { task: 1 } : {}) } });

// Each -> { list, forecast, items }
export const saveForecast = (header) => eppRequest({ url: F.SAVE, method: "POST", data: header });
export const saveForecastQuantities = (id, quantities) =>
  eppRequest({ url: F.SAVE, method: "POST", data: { id, quantities } });
export const uploadForecast = (id, upload) => eppRequest({ url: F.SAVE, method: "POST", data: { id, upload } });
export const sendForecast = (id) => eppRequest({ url: F.SEND, method: "POST", data: { id } });
