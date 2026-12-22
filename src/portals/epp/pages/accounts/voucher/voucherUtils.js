import { useEffect, useState } from "react";
import { handleError } from "../../../../../shared/services/errorHandler";
import { ok } from "../../outward/outwardUtils";

/* Helpers shared by the voucher pages (Miscellaneous / Advance Voucher, Expense Voucher). */

/** Options from the server for a key (parties of a type, a party's defaults, an account's cost centres...). */
export const useRemote = (key, load, pick, context, title) => {
  const [state, setState] = useState({ key: "", data: null });
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    load(key)
      .then(
        (res) =>
          active &&
          setState({
            key,
            data: pick(ok(res, `Unable to load the ${context}.`)),
          }),
      )
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, {
          context: title,
          fallback: `Unable to load the ${context}.`,
        });
        setState({ key, data: pick({}) });
      });
    return () => {
      active = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- load / pick are fixed per use
  if (!key) return { data: pick({}), loading: false, ready: false };
  return {
    data: state.key === key ? state.data : pick({}),
    loading: state.key !== key,
    ready: state.key === key,
  };
};

/** Options with the row's own value added when it isn't listed (e.g. no longer active). */
export const withKept = (options, value, label) =>
  value && !options.some((o) => o.value === value)
    ? [...options, { value, label: label || value }]
    : options;

/** "2026-12-04" + 45 days -> "2027-01-18" ("" when either is missing). */
export const addDays = (iso, days) => {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + (Number(days) || 0));
  return d.toISOString().slice(0, 10);
};
