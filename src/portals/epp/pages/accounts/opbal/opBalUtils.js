import { useEffect, useState } from "react";
import { handleError } from "../../../../../shared/services/errorHandler";
import { getAcctCctrs } from "../../../services/eppOpBalService";
import { ok } from "../../outward/outwardUtils";

/** "1234567.5" -> "12,34,567.50" (Indian grouping); "" / null -> "0.00". */
export const money = (v) => {
  const n = Number(v) || 0;
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/** Amount checks for the form: { FIELD: message } for those that aren't numbers with up to 2 decimals. */
export const amountErrors = (values, fields, { negative = [] } = {}) =>
  Object.fromEntries(
    Object.entries(fields)
      .map(([name, label]) => {
        const v = String(values[name] ?? "").replace(/,/g, "").trim();
        if (v === "") return null;
        if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(v)) return [name, `Please enter the ${label} as a number.`];
        if (v.startsWith("-") && !negative.includes(name)) return [name, `The ${label} can't be negative.`];
        if ((v.split(".")[1] || "").length > 2) return [name, `The ${label} can have at most 2 decimals.`];
        return null;
      })
      .filter(Boolean),
  );

/** "1234.00" as typed in the form ("0.00" shows as ""). */
export const amountInput = (v) => (Number(v) ? String(v) : "");

/**
 * The cost centres of an account for a form: { options, loading }. `keep` = the cost centre the
 * row has (offered even if it's no longer set up for the account).
 */
export const useAcctCctrs = (screen, acct, keep) => {
  const [state, setState] = useState({ key: "", options: [] });
  const key = `${acct}/${keep || ""}`;
  useEffect(() => {
    if (!acct) return undefined;
    let active = true;
    getAcctCctrs(screen, acct, keep || "")
      .then((res) => active && setState({ key, options: ok(res, "Unable to load the cost centres.").cctrs || [] }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Op. Balance", fallback: "Unable to load the cost centres." });
        setState({ key, options: [] });
      });
    return () => {
      active = false;
    };
  }, [screen, acct, keep, key]);
  if (!acct) return { options: [], loading: false };
  return { options: state.key === key ? state.options : [], loading: state.key !== key };
};
