import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* QA > Maintenance > Instrument (menu instrument.php). */

const C = EPP_API.INSTRUMENT;

// { canEdit, site, list: [{ id, code, descr, make, freq, cal, maint, tests, changedOn, changedBy, changedKey }], sizes }
export const getInstruments = () => eppRequest({ url: C.GET, method: "GET" });

// One instrument: { instrument: { id, code, descr, make, freq, sop, asset, calLabel, maintLabel, cal: [], maint: [], tests } }
export const getInstrument = (id) => eppRequest({ url: C.GET, method: "GET", params: { id } });

// Each answers with { instrument (null after delete), list }
export const saveInstrument = (form) => eppRequest({ url: C.SAVE, method: "POST", data: { action: "save", ...form } });
export const deleteInstrument = (id) => eppRequest({ url: C.SAVE, method: "POST", data: { action: "delete", id } });
