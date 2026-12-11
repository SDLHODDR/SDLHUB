import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Terms pages (kind: purchase, ...): one code table each. */

// { canEdit, terms: [{ code, label, status }], options, sizes }
export const getTermSetup = (kind) => eppRequest({ url: EPP_API.TERMS.SETUP, method: "GET", params: { kind } });

// { code, status, openTask, basic }
export const getTerm = (kind, code) => eppRequest({ url: EPP_API.TERMS.GET, method: "GET", params: { kind, code } });

// Cost centres of an account.
export const getTermCctrs = (kind, acct) =>
  eppRequest({ url: EPP_API.TERMS.OPTIONS, method: "GET", params: { kind, acct } });

// code "" = new. Returns { term, terms }.
export const saveTerm = (kind, code, row) =>
  eppRequest({ url: EPP_API.TERMS.SAVE, method: "POST", data: { kind, code, row } });

// Every row, for the table view: [{ code, status, changedOn, changedBy, values }].
export const getTermRows = (kind) => eppRequest({ url: EPP_API.TERMS.ROWS, method: "GET", params: { kind } });
