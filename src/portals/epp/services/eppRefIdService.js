import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Masters > Ref ID A/c Instruction (read-only). */

// { year: { code, label }, series: [{ value, label }] }
export const getRefIdOptions = () =>
  eppRequest({
    url: EPP_API.REF_ID.OPTIONS,
    method: "GET",
    dedupe: true,
  });

// Entries and log of one transaction in the chosen EPP year.
export const getRefIdAcctInst = (series, refId) =>
  eppRequest({
    url: EPP_API.REF_ID.GET,
    method: "GET",
    params: { series, refId },
  });
