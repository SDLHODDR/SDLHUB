import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Tax Master > Tax Environments: tax codes (base, set, rates) and environments. */

// { canEdit, envs, codes, options, sizes }
export const getTaxSetup = () => eppRequest({ url: EPP_API.TAX_SETUP.SETUP, method: "GET" });

// { code, descr, status, openTask, pending, states, seqs, ... }
export const getTaxEnv = (code) => eppRequest({ url: EPP_API.TAX_SETUP.ENV, method: "GET", params: { code } });

// { code, descr, status, values, cctr, base, baseSeq, set, rates, usedIn, ... }
export const getTaxCode = (code) => eppRequest({ url: EPP_API.TAX_SETUP.CODE, method: "GET", params: { code } });

// [{ value, label }]
export const getTaxCctrs = (acct) => eppRequest({ url: EPP_API.TAX_SETUP.CCTRS, method: "GET", params: { acct } });

// section: code | base | baseSeq | set | rate | env | envState | envSeq. key "" = new code / environment.
// Returns { taxCode, codes, seqCodes } or { env, envs }; field errors in error.data.errors.
export const saveTaxSetup = (section, key, row) =>
  eppRequest({ url: EPP_API.TAX_SETUP.SAVE, method: "POST", data: { section, key, row } });

// section: envState | envSeq | baseSeq. Returns { env } or { taxCode }.
export const deleteTaxRow = (section, key, id) =>
  eppRequest({ url: EPP_API.TAX_SETUP.DELETE, method: "POST", data: { section, key, id } });

// Returns { env }.
export const sendTaxEnvAuth = (code) => eppRequest({ url: EPP_API.TAX_SETUP.SEND, method: "POST", data: { code } });
