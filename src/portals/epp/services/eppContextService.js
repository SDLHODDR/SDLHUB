import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

// Year and company lists for the EPP entry popup, the suggested selection and the
// current choice (null until one is made in this login session).
export const getEppContext = () =>
  eppRequest({
    url: EPP_API.CONTEXT.GET,
    method: "GET",
    dedupe: true,
  });

// Fired after the EPP year / company changes, so open pages and the header reload.
export const EPP_CONTEXT_CHANGED = "epp-context-changed";

// Sets the EPP year and company for this login session.
export const setEppContext = async ({ year, site }) => {
  const res = await eppRequest({
    url: EPP_API.CONTEXT.SET,
    method: "POST",
    data: { year, site },
  });
  if (res?.status)
    window.dispatchEvent(
      new CustomEvent(EPP_CONTEXT_CHANGED, { detail: res.data }),
    );
  return res;
};
