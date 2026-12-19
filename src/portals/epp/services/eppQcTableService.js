import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* QA > Masters > QC Table (old qc_table.php, task "qc_table"). */

const C = EPP_API.QC_TABLE;

// { canEdit, list, sizes[, table, specs, specOpts] }
export const getQcTable = (code = "") => eppRequest({ url: C.GET, method: "GET", params: code ? { code } : {} });

const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// Each -> { code, list, table, specs, specOpts }
export const saveQcTable = (values) => save({ action: "save", ...values });
export const addQcTableSpec = (code, specCode, expected) => save({ action: "addSpec", code, specCode, expected });
export const deleteQcTableSpec = (code, specCode) => save({ action: "deleteSpec", code, specCode });
export const sendQcTable = (code) => save({ action: "send", code });
