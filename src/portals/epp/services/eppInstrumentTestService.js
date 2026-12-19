import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* QA > Maintenance > Calibration Test / Maintenance Test (type C / M). */

const C = EPP_API.INSTRUMENT_TEST;
const save = (type, data) => eppRequest({ url: C.SAVE, method: "POST", data: { type, ...data } });

// { canEdit, site, list, instruments, sizes, fromDate, toDate, today }
export const getInstrumentTests = (type) => eppRequest({ url: C.GET, method: "GET", params: { type } });

// One test: { test: { id, instrument, date, remarks, values: [{ name, value }], status, statusText, checkedBy, ... } }
export const getInstrumentTest = (type, id) => eppRequest({ url: C.GET, method: "GET", params: { type, id } });

// A new test's instrument: { instrument: { id, code, descr, make, freq, sop, asset, label, params, lastDone, nextDue } }
export const getTestInstrument = (type, instrument) =>
  eppRequest({ url: C.GET, method: "GET", params: { type, instrument } });

// Each answers with { test (null after delete), list, instruments }
export const saveInstrumentTest = (type, form) => save(type, { action: "save", ...form });
export const sendInstrumentTest = (type, id) => save(type, { action: "send", id });
export const deleteInstrumentTest = (type, id) => save(type, { action: "delete", id });
