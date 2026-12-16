import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Masters > BMR Machine (BCS_BMR_MACHINES): the machines a work order's process can be given. */

// { canEdit, site, sizes, types, units, list: [{ id, code, label, typeId, typeName, site, descr, capacity, minQty, unit,
// assetCode, changedOn, changedBy }] }
export const getBmrMachines = () => eppRequest({ url: EPP_API.BMR_MACHINE.GET, method: "GET" });

// { id?, typeId, descr, capacity, minQty, unit, assetCode } -> { id, list }
export const saveBmrMachine = (values) => eppRequest({ url: EPP_API.BMR_MACHINE.SAVE, method: "POST", data: values });
