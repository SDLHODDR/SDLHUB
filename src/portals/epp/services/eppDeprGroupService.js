import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Accounts > Asset > Item Group (old depr_item_groups.php): depreciation item groups and their rates. */

const D = EPP_API.DEPR_GROUP;

// { canEdit, list, sizes, itemGroups, methods, purposes, types[, group, rates] }
export const getDeprGroup = (id = "") => eppRequest({ url: D.GET, method: "GET", params: id ? { id } : {} });

// Each -> as getDeprGroup for the group
const save = (data) => eppRequest({ url: D.SAVE, method: "POST", data });
export const saveDeprGroup = (id, values) => save({ action: "group", id, ...values });
export const addDeprRate = (id, values) => save({ action: "addRate", id, ...values });
export const deleteDeprRate = (id, rateId) => save({ action: "deleteRate", id, rateId });
