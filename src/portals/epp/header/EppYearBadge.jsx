import { useCallback, useEffect, useState } from "react";
import { EPP_CONTEXT_CHANGED, getEppContext } from "../services/eppContextService";
import "./eppHeader.css";

/*
 * EPP's financial year next to the header logo ("FY 26-27"), as in the old EPP. The year is
 * chosen once when entering EPP and stays for the login session.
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
    <span className="epp-hdr-fy" title={`Financial year ${context.yearLabel || context.year}`}>
      FY {context.year}
    </span>
  );
};

export default EppYearBadge;
