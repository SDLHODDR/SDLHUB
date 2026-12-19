import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* QA > Masters > QC Item Specs (old qc_spec_item.php). */

const C = EPP_API.QC_SPEC_ITEM;
const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// { canEdit, site, list: [{ code, descr, specs, changedOn, changedBy, changedKey }], sizes }
export const getQcSpecItems = () => eppRequest({ url: C.GET, method: "GET" });

// One item: { item, specs: [{ specCode, descr, expected, seq }], specOpts, tableOpts }
export const getQcSpecItem = (item) => eppRequest({ url: C.GET, method: "GET", params: { item } });

// The company's items with no tests yet -> { status, data: [{ value, label, descr }] } (EppSearchSelect)
export const searchNewQcSpecItems = (q = "") => eppRequest({ url: C.GET, method: "GET", params: { new: 1, q } });

// Each answers with the item (as getQcSpecItem) and the picker's list
export const saveQcSpecItem = (item, rows) => save({ action: "save", item, rows });
export const addQcSpecTables = (item, tables) => save({ action: "addTables", item, tables });
export const addQcSpecItemSpec = (item, specCode, expected) => save({ action: "addSpec", item, specCode, expected });
export const deleteQcSpecItemSpec = (item, specCode) => save({ action: "deleteSpec", item, specCode });
