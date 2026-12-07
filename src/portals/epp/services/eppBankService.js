import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Vendor Master > Bank. Every save sends the bank for authorization. */

// { canEdit, banks: [{ code, label, status }], options, sizes }
export const getBankSetup = () => eppRequest({ url: EPP_API.BANK.SETUP, method: "GET" });

// { code, status, openTask, basic (SITE_CODE: [sites]), cctrBal, cctrBc, cctrCfAp, cctrCfAr, cctrOd, cctrCf, ... }
export const getBank = (code) => eppRequest({ url: EPP_API.BANK.GET, method: "GET", params: { code } });

// Cost centres of an account.
export const getBankCctrs = (acct) =>
  eppRequest({ url: EPP_API.BANK.OPTIONS, method: "GET", params: { kind: "cctr", acct } });

// code "" = new (row.BANK_CODE is the new code). Returns { bank, banks }.
export const saveBank = (code, row) => eppRequest({ url: EPP_API.BANK.SAVE, method: "POST", data: { code, row } });
