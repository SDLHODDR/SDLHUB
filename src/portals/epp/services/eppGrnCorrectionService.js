import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Data Process > GRN: correcting a confirmed, not yet vouched GRN. */

// { grns: [{ value, label }], taxEnvs: [{ value, label }], site }
export const getGrnCorrectionSetup = () => eppRequest({ url: EPP_API.GRN_CORRECTION.SETUP, method: "GET" });

// { tranId, date, purcOrder, poDate, suppCode, suppName, amount, tax, netAmt, glAmount, needsProcess, lines, taxes, totals }
export const getGrnCorrection = (id) => eppRequest({ url: EPP_API.GRN_CORRECTION.GET, method: "GET", params: { id } });

// Saves one line at once (tax worked out again). Returns the GRN; field errors in error.data.errors.
export const saveGrnLine = (tranId, lineId, values) =>
  eppRequest({ url: EPP_API.GRN_CORRECTION.SAVE_LINE, method: "POST", data: { tranId, lineId, ...values } });

// Reverses and posts the GL again. Returns the GRN.
export const processGrnCorrection = (tranId) =>
  eppRequest({ url: EPP_API.GRN_CORRECTION.PROCESS, method: "POST", data: { tranId } });
