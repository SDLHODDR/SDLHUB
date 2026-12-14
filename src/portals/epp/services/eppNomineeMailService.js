import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Nominee Mail. */

const N = EPP_API.NOMINEE_MAIL;

// { sites, mailOn, groups? (site given), rows? (site + group): [{ code, name, email, doj, esi, mailedOn }] }
export const getNomineeMail = (site = "", group = "") =>
  eppRequest({ url: N.GET, method: "GET", params: { site, group } });

// emps: { <emp code>: "ESI" | "NON_ESI" } -> { sent, noEmail, rows }
export const sendNomineeMail = (site, group, emps) =>
  eppRequest({ url: N.SEND, method: "POST", data: { site, group, emps } });
