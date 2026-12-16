import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppPdf } from "./eppAllocOrderService";

/* Production > Masters > BMR Template (BCS_BMR_TEMPLATE): the batch manufacturing record forms BOMs can use. */

// { canEdit, site, maxDescr, processes, layouts, list: [{ id, code, processId, processName, descr, site, layout, layoutName,
// canPrint, changedOn, changedBy, changedKey }] }
export const getBmrTemplates = () => eppRequest({ url: EPP_API.BMR_TEMPLATE.GET, method: "GET" });

// { id?, processId, descr, layout } -> { id, list }
export const saveBmrTemplate = (values) => eppRequest({ url: EPP_API.BMR_TEMPLATE.SAVE, method: "POST", data: values });

// A template's blank form, in a new tab.
export const printBmrTemplate = (id) => openEppPdf(EPP_API.BMR_TEMPLATE.PRINT, { id });
