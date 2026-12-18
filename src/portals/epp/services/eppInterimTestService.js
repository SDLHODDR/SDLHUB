import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Transaction > Interim Test (old intrm_test.php). */

const C = EPP_API.INTERIM_TEST;
const get = (params) => eppRequest({ url: C.GET, method: "GET", params });
const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// { canEdit, newDate, minDate, maxDate, orders, stages, units, dests, qcTables, tests, sizes, test|null, can, specs, specOpts }
export const getInterimTest = (id = "", fromTask = false) =>
  get({ ...(id ? { id } : {}), ...(fromTask ? { task: 1 } : {}) });

// The site's tests of a month (YYYY-MM)
export const getInterimTestMonth = (month) => get({ month });

// The request (Production): { id?, workOrder, requestFor, date, stage, dest, containerQty, sampleQty, unit, sampleDate }
export const saveInterimTest = (payload) => save({ action: "save", ...payload });
// Saves it, then sends it to QC
export const sendInterimTest = (payload) => save({ action: "send", ...payload });

// QC: { arNo, results: { detId: actual result } }
export const saveInterimResults = (id, arNo, results) => save({ action: "saveResults", id, arNo, results });
// Saves them, then sends for authorization
export const sendInterimResults = (id, arNo, results) => save({ action: "sendResults", id, arNo, results });

export const addInterimQcTable = (id, qcTable) => save({ action: "addQcTable", id, qcTable });
export const addInterimSpec = (id, specCode) => save({ action: "addSpec", id, specCode });
export const deleteInterimSpec = (id, detId) => save({ action: "deleteSpec", id, detId });
