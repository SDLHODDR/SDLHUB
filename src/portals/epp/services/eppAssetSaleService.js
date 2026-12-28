import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Asset > Asset Sales (old asset_sales.php): an asset's sale, with its tax and profit / loss. */

const A = EPP_API.ASSET_SALE;

// { list, sale, assets, envs, accounts, costCentres, canEdit }
export const getAssetSale = (id = "") => eppRequest({ url: A.GET, method: "GET", params: id ? { id } : {} });
// The customer picker: [{ value, label }]
export const searchAssetSaleCustomers = (q) => eppRequest({ url: A.GET, method: "GET", params: { search: "cust", q } });
// What the form shows for the picks: { chap, class, envs, env, book, tax, total, profit, loss }
export const calcAssetSale = (id, values) =>
  eppRequest({ url: A.GET, method: "GET", params: { calc: 1, ...(id ? { id } : {}), ...values } });
// id "" = a new sale; answers as getAssetSale(id)
export const saveAssetSale = (id, values) => eppRequest({ url: A.SAVE, method: "POST", data: { ...values, id } });
