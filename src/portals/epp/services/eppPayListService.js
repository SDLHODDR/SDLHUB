import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { downloadEppFile } from "./eppAllocOrderService";

/* Accounts > Lists/Reports > Payment (old list_payment.php). */

const P = EPP_API.PAY_LIST;
const get = (params) => eppRequest({ url: P.GET, method: "GET", params });

// { types, site, from, to }
export const getPayListSetup = () => get({});
// { parties: [{ value, label }] } of a sundry type at the site
export const getPayListParties = (type) => get({ kind: "parties", type });
// { rows, total, vouchers, payAmt, debAmt }: one page of { type, code, from, to, search, cols, first, rows, sortField, sortOrder }
export const getPayListPage = (params) => get({ kind: "page", ...params });
// Every row of the search as Excel
export const exportPayList = (params) => downloadEppFile(P.EXPORT, params, "Payments.xlsx");
