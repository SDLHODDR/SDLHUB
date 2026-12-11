import { useCallback, useEffect, useState } from "react";
import { EPP_CONTEXT_CHANGED, getEppContext } from "../services/eppContextService";
import "./eppHeader.css";

/*
 * EPP's site and financial year next to the header logo ("SDLHO - FY 26-27"; the year in navy). The
 * year is chosen once when entering EPP and stays for the login session; the site follows the switcher.
 */
const EppYearBadge = () => {
  const [context, setContext] = useState(null);

  const load = useCallback(() => {
    getEppContext()
      .then((res) => res?.status && setContext(res.data?.context || null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(EPP_CONTEXT_CHANGED, load);
    return () => window.removeEventListener(EPP_CONTEXT_CHANGED, load);
  }, [load]);

  if (!context?.year) return null;

  return (
    <span
      className="epp-hdr-fy"
      title={`Site ${context.siteLabel || context.site} · Financial year ${context.yearLabel || context.year}`}
    >
      {context.site && <span className="epp-hdr-fy-site">{context.site} - </span>}
      <span className="epp-hdr-fy-year">FY {context.year}</span>
    </span>
  );
};

export default EppYearBadge;
