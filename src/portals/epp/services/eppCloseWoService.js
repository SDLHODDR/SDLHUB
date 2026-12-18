import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Transaction > Close Work Order (old close_work_order.php). */

const C = EPP_API.CLOSE_WO;

// { canEdit, newDate, minDate, maxDate[, date, orders] }
export const getCloseWo = (date = "") => eppRequest({ url: C.GET, method: "GET", params: date ? { date } : {} });

// -> { date, orders }
export const closeWorkOrders = (date, workOrders) =>
  eppRequest({ url: C.SAVE, method: "POST", data: { date, workOrders } });
