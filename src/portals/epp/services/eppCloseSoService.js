import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Transaction > SO Close. */

const C = EPP_API.CLOSE_SO;

// { canEdit, date, customers } ; withRows (Get Data): + rows (the open orders with their chains)
export const getCloseSo = (withRows = false, cust = "") =>
  eppRequest({ url: C.GET, method: "GET", params: withRows ? { rows: 1, cust } : {} });

// Closes the ticked orders -> { closed, date, customers, rows }
export const closeSaleOrders = (orders, cust = "") =>
  eppRequest({ url: C.ACTION, method: "POST", data: { action: "close", orders, cust } });
