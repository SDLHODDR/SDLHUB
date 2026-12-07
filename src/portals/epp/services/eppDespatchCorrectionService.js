import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Data Process > Despatch: correcting the rates of a confirmed despatch (sales invoice). */

// { despatches: [{ value, label }], site }
export const getDespatchCorrectionSetup = () =>
  eppRequest({ url: EPP_API.DESPATCH_CORRECTION.SETUP, method: "GET" });

// { despId, date, sordNo, custCode, custName, amount, adjusted, glAmount, needsProcess, rounding, lines, taxes, creditNotes, totals }
export const getDespatchCorrection = (id) =>
  eppRequest({ url: EPP_API.DESPATCH_CORRECTION.GET, method: "GET", params: { id } });

// Works out a line for typed rates (nothing saved): { schemeDisc, taxAmt, total }; field errors in error.data.errors.
export const previewDespatchLine = (despId, lineId, RATE, RATE_CLG) =>
  eppRequest({ url: EPP_API.DESPATCH_CORRECTION.PREVIEW, method: "POST", data: { despId, lineId, RATE, RATE_CLG } });

// lines: [{ id, RATE, RATE_CLG }]. Saves and posts again; returns the despatch.
export const saveDespatchCorrection = (despId, lines) =>
  eppRequest({ url: EPP_API.DESPATCH_CORRECTION.SAVE, method: "POST", data: { despId, lines } });
