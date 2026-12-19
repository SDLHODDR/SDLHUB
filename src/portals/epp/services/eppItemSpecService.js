import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* QA > Masters > Item Specs (old qc_specification.php). */

const C = EPP_API.ITEM_SPEC;

// { canEdit, site, list, sizes }
export const getItemSpecs = () => eppRequest({ url: C.GET, method: "GET" });

// The company's items with no specification yet -> { status, data: [{ value, label, descr }] } (EppSearchSelect)
export const searchNewSpecItems = (q = "") => eppRequest({ url: C.GET, method: "GET", params: { new: 1, q } });

// { code, isNew?, standard, revisionDate, revisionNo, active } -> { code, row, list }
export const saveItemSpec = (values) => eppRequest({ url: C.SAVE, method: "POST", data: values });
