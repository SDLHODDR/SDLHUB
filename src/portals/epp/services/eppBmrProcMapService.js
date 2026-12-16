import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Masters > BMR Machine Process Map (BCS_BMR_PROC_MACH_MAP): the machine types of each BMR process. */

// { canEdit, types: [{value, label}], list: [{ code, label, changedOn, changedBy, types: [{ id, name, changedOn, changedBy }] }] }
export const getBmrProcMap = () => eppRequest({ url: EPP_API.BMR_PROC_MAP.GET, method: "GET" });

// { processId, typeIds } -> { list }; an empty typeIds removes the process's mapping
export const saveBmrProcMap = (values) => eppRequest({ url: EPP_API.BMR_PROC_MAP.SAVE, method: "POST", data: values });
