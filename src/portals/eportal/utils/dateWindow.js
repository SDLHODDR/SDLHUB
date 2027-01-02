import { useEffect, useState } from "react";
import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/*
 * The dates an employee may apply Outdoor Duty ("OD") or Leave ("LEAVE") for, from EPT_SYS_PARAM
 * (backend common/dateWindow.php, which also checks them on save).
 * Window: { from, to, today, backDays, extra: [[from, to], ...], message } (dates YYYY-MM-DD).
 */

const cache = {};

export const getDateWindow = (module) => {
  if (!cache[module]) {
    cache[module] = eportalRequest({
      url: EPORTAL_API.MASTERS.DATE_WINDOW,
      method: "GET",
      params: { module },
      dedupe: true,
    })
      .then((res) => (res?.status && res.data?.from ? { ...res.data, message: res.message } : null))
      .catch(() => null)
      .finally(() => {
        // Loaded again on the next page visit (the window moves with the date and the settings).
        setTimeout(() => delete cache[module], 60 * 1000);
      });
  }
  return cache[module];
};

/** The window, or null while loading / when it could not be loaded (the save still checks it). */
export const useDateWindow = (module) => {
  const [dateWindow, setDateWindow] = useState(null);
  useEffect(() => {
    let live = true;
    getDateWindow(module).then((w) => live && setDateWindow(w));
    return () => {
      live = false;
    };
  }, [module]);
  return dateWindow;
};

const ymdOf = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** True when the date may be applied for; also true while the window is not known. */
export const inDateWindow = (dateWindow, date) => {
  if (!dateWindow) return true;
  const ymd = ymdOf(date);
  if (!ymd) return false;
  if (ymd >= dateWindow.from && ymd <= dateWindow.to) return true;
  return (dateWindow.extra || []).some(([from, to]) => ymd >= from && ymd <= to);
};

const toDate = (ymd) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** The first and last date a date picker can show (extra ranges included); null while unknown. */
export const dateWindowBounds = (dateWindow) => {
  if (!dateWindow) return { minDate: null, maxDate: null };
  const froms = [dateWindow.from, ...(dateWindow.extra || []).map(([f]) => f)].sort();
  const tos = [dateWindow.to, ...(dateWindow.extra || []).map(([, t]) => t)].sort();
  return { minDate: toDate(froms[0]), maxDate: toDate(tos[tos.length - 1]) };
};
