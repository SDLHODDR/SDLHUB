import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Asset > Add Asset (old asset_add.php): the assets of a GRN of item series AS. */

const A = EPP_API.ASSET_ADD;

// { list, grn, rows, status, statusText, actions, assets, canEdit, canSend }
export const getAssetAddTask = (task) => eppRequest({ url: A.GET, method: "GET", params: { task } });
export const getAssetAddGrn = (grn = "") => eppRequest({ url: A.GET, method: "GET", params: grn ? { grn } : {} });

// ref: { task } from the add_asset task, { grn } from the menu. Each -> as getAssetAddTask / getAssetAddGrn
export const saveAssetAdd = (ref, rows) =>
  eppRequest({ url: A.SAVE, method: "POST", data: { action: "save", ...ref, rows } });
export const sendAssetAdd = (ref) => eppRequest({ url: A.SAVE, method: "POST", data: { action: "send", ...ref } });
