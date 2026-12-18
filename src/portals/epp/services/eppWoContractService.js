import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Transaction > Work Order (Contract) (old subcontrct_wo.php). */

const C = EPP_API.WO_CONTRACT;
const get = (params) => eppRequest({ url: C.GET, method: "GET", params });
const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// { canEdit, newDate, minDate, maxDate, suppliers, boms, packBoms, contracts, contract|null, bom|null, lines, issued, packs }
export const getWoContract = (id = "", fromTask = false) =>
  get({ ...(id ? { id } : {}), ...(fromTask ? { task: 1 } : {}) });

// A BOM for the form -> { bom: { bomCode, descr, itemName, batchQty, unit, blocked } }; pack: a packing BOM
export const getWoContractBom = (bom, pack = false) => get({ bom, ...(pack ? { pack: 1 } : {}) });

// Get Data: the Work Order tab's materials -> { bom, lines }
export const getWoContractMaterials = ({ bomCode, quantity, date }) => get({ bom: bomCode, quantity, date });

// The site's contracts of a month (YYYY-MM)
export const getWoContractMonth = (month) => get({ month });

// The Work Order tab: { id?, date, suppCode, refOrder, bomCode, quantity, remarks, choices } -> the contract
export const saveWoContract = (payload) => save({ action: "save", ...payload });

export const addWoContractPack = (id, { bomCode, quantity, used }) =>
  save({ action: "addPack", id, bomCode, quantity, used });

export const deleteWoContractPack = (id, packId) => save({ action: "deletePack", id, packId });

export const sendWoContract = (id) => save({ action: "send", id });
