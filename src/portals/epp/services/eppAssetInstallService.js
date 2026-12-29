import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Asset > Asset Install (old asset_install.php): an asset's installation. */

const A = EPP_API.ASSET_INSTALL;

// { list, install, assets, locations, sizes, canEdit }
export const getAssetInstall = (id = "") => eppRequest({ url: A.GET, method: "GET", params: id ? { id } : {} });
// id "" = a new install; answers as getAssetInstall(id)
export const saveAssetInstall = (id, values) => eppRequest({ url: A.SAVE, method: "POST", data: { ...values, id } });
