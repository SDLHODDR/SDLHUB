import { useEffect, useState } from "react";
import { EPP_CONTEXT_CHANGED } from "../../../services/eppContextService";

/* Accounts > Transaction Setup: helpers shared by its screens. */

/** A number that goes up when the EPP year / site is changed (reload what depends on it). */
export const useEppContextVersion = () => {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const reload = () => setVersion((v) => v + 1);
    window.addEventListener(EPP_CONTEXT_CHANGED, reload);
    return () => window.removeEventListener(EPP_CONTEXT_CHANGED, reload);
  }, []);
  return version;
};

/** The options that may be picked: active ones, and the inactive one already chosen. */
export const pickable = (options, current) =>
  (options || []).filter((o) => !o.inactive || (Array.isArray(current) ? current.includes(o.value) : o.value === current));

/** "CODE - Description" (just the code when there's no description). */
export const codeText = (code, descr) => (code ? `${code}${descr ? ` - ${descr}` : ""}` : "-");

/** "2026-12-22" -> "22-Dec-2026" ("" stays ""). */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const isoText = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${m[3]}-${MONTHS[Number(m[2]) - 1]}-${m[1]}` : iso || "";
};

/** Today as "YYYY-MM-DD" (local time). */
export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
