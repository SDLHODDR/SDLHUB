import { useEffect, useState } from "react";
import { getEppMenu } from "../services/eppMenuService";
import { normalizeEppMenu } from "./eppMenuData";
import { notifyError } from "../../../shared/services/alertService";

const STORAGE_KEY = "EPP_MENU_CACHE";

const readCache = () => {
  try {
    const cached = sessionStorage.getItem(STORAGE_KEY);
    return cached ? normalizeEppMenu(JSON.parse(cached)) : null;
  } catch {
    return null;
  }
};

/*
 * The user's EPP menu. Shown at once from this tab's cache, then refreshed from the
 * server (the menu bar and the Reports / screen pages share one request).
 * Returns {modules, loading}.
 */
export const useEppMenu = () => {
  const [modules, setModules] = useState(() => readCache());

  useEffect(() => {
    let active = true;
    getEppMenu()
      .then((res) => {
        if (!active) return;
        if (!res?.status)
          throw new Error(res?.message || "Unable to load EPP menus.");
        const raw = res.data || [];
        setModules(normalizeEppMenu(raw));
        try {
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(raw));
        } catch {
          // Cache is optional.
        }
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        notifyError(error?.message || "Unable to load EPP menus.");
        setModules((current) => current || []);
      });
    return () => {
      active = false;
    };
  }, []);

  return { modules: modules || [], loading: modules === null };
};
