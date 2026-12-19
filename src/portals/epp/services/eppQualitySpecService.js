import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* QA > Masters > QC Specification (old quality_specs.php, task "quality_spec"). */

const C = EPP_API.QUALITY_SPEC;

// { canEdit, list, options, sizes[, spec, tech] }
export const getQualitySpec = (code = "") => eppRequest({ url: C.GET, method: "GET", params: code ? { code } : {} });

const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// Each -> { code, list, spec, tech }
export const saveQualitySpec = (values) => save({ action: "save", ...values });
export const saveQualitySpecTech = (code, row) => save({ action: "saveTech", code, ...row });
export const deleteQualitySpecTech = (code, id) => save({ action: "deleteTech", code, id });
export const sendQualitySpec = (code) => save({ action: "send", code });
