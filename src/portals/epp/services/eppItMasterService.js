import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Masters > Interim Test Master (edit_intrm_test_mst.php, task "intrm_test_mst"). */

const C = EPP_API.INTRM_TEST_MST;

// { canEdit, list, options, sizes[, test, specs, specOpts] }
export const getItMaster = (id = "") => eppRequest({ url: C.GET, method: "GET", params: id ? { id } : {} });

const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// Each -> { id, list, test, specs, specOpts }
export const saveItMaster = (values) => save({ action: "save", ...values });
export const addItMasterQcTable = (id, qcTable) => save({ action: "addQcTable", id, qcTable });
export const addItMasterSpec = (id, specCode) => save({ action: "addSpec", id, specCode });
export const deleteItMasterSpec = (id, detId) => save({ action: "deleteSpec", id, detId });
export const sendItMaster = (id) => save({ action: "send", id });
