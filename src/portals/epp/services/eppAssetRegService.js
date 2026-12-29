import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Asset > Asset Register (old asset_register.php): an asset's details, with authorization. */

const A = EPP_API.ASSET_REG;

// { list, asset, sizes, canEdit, canSend, itemGroups, locations, assetTypes, deprTypes, currencies, deprGroups }
export const getAssetReg = (id = "") => eppRequest({ url: A.GET, method: "GET", params: id ? { id } : {} });
// A new asset's item / supplier picker: [{ value, label }]
export const searchAssetRegItems = (q) => eppRequest({ url: A.GET, method: "GET", params: { search: "item", q } });
export const searchAssetRegSuppliers = (q) => eppRequest({ url: A.GET, method: "GET", params: { search: "supp", q } });
export const getAssetRegTask = (task) => eppRequest({ url: A.GET, method: "GET", params: { task } });

// Each -> as getAssetReg for the asset
export const saveAssetReg = (id, values) =>
  eppRequest({ url: A.SAVE, method: "POST", data: { ...values, action: "save", id } });
export const sendAssetReg = (id) => eppRequest({ url: A.SAVE, method: "POST", data: { action: "send", id } });
