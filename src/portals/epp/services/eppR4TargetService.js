import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Masters > Target Capturing (BCS_R4_TGT): the regional targets of the R4 sales report. */

// { rows: [{ id, values, stateName, changedOn, changedBy }], fields, states }
export const getR4Targets = () => eppRequest({ url: EPP_API.R4_TARGET.GET, method: "GET" });

// No id = new row. Returns the page data plus { saved: id }.
export const saveR4Target = ({ id, values }) =>
  eppRequest({ url: EPP_API.R4_TARGET.SAVE, method: "POST", data: { id: id || "", values } });
