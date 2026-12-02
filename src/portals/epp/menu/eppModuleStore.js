import { useSyncExternalStore } from "react";

/*
 * The EPP module picked in the module bar (System, Admin, ...), whose menus the sidebar
 * shows. Shared by the bar and the sidebar; kept for the browser tab.
 */
const STORAGE_KEY = "EPP_SELECTED_MODULE";
const listeners = new Set();

let selected = (() => {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
})();

export const setSelectedEppModule = (moduleId) => {
  const next = moduleId ? String(moduleId) : null;
  if (next === selected) return;
  selected = next;
  try {
    if (next) sessionStorage.setItem(STORAGE_KEY, next);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Remembering the module is optional.
  }
  listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useSelectedEppModule = () =>
  useSyncExternalStore(subscribe, () => selected);

/* ---------- Sidebar collapsed to an icon strip (remembered on this browser) ---------- */

const COLLAPSED_KEY = "EPP_SIDEBAR_COLLAPSED";
const collapseListeners = new Set();

let collapsed = (() => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
})();

export const setEppSidebarCollapsed = (value) => {
  if (Boolean(value) === collapsed) return;
  collapsed = Boolean(value);
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    // Remembering it is optional.
  }
  collapseListeners.forEach((listener) => listener());
};

const subscribeCollapsed = (listener) => {
  collapseListeners.add(listener);
  return () => collapseListeners.delete(listener);
};

export const useEppSidebarCollapsed = () =>
  useSyncExternalStore(subscribeCollapsed, () => collapsed);
