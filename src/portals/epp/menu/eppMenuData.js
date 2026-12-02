/*
 * EPP menu data: getMenu.php returns modules -> menus -> screens. Menus of type "F"
 * list their screens; type "R" (reports) group them by report group. Here it is turned
 * into plain arrays with the app routes each entry opens.
 */

export const EPP_HOME = "/epp/dashboard";
export const eppScreenPath = (screenId) => `/epp/screen/${screenId}`;

const MODULE_ICONS = {
  system: "ti ti-settings",
  admin: "ti ti-users",
  purchase: "ti ti-shopping-cart",
  stores: "ti ti-building-warehouse",
  production: "ti ti-building-factory-2",
  qa: "ti ti-microscope",
  sales: "ti ti-chart-line",
  accounts: "ti ti-calculator",
};

export const moduleIcon = (name) =>
  MODULE_ICONS[
    String(name || "")
      .trim()
      .toLowerCase()
  ] || "ti ti-layout-grid";

// Heading icon by the menu's name ("Masters", "Transaction", "Reports" ...).
export const menuIcon = (name, type) => {
  const n = String(name || "").toLowerCase();
  if (type === "R" || n.includes("report")) return "ti ti-report-analytics";
  if (n.includes("master")) return "ti ti-database";
  if (n.includes("transaction") || n.includes("voucher"))
    return "ti ti-arrows-exchange";
  if (n.includes("payroll") || n.includes("payment") || n.includes("receipt"))
    return "ti ti-cash";
  if (n.includes("process")) return "ti ti-player-play";
  if (n.includes("attendance")) return "ti ti-calendar-check";
  if (n.includes("asset")) return "ti ti-box";
  if (n.includes("budget")) return "ti ti-chart-pie";
  if (n.includes("price")) return "ti ti-tag";
  if (n.includes("tax")) return "ti ti-receipt-tax";
  if (n.includes("maintenance")) return "ti ti-tool";
  return "ti ti-folder";
};

const toList = (value) =>
  Array.isArray(value) ? value : Object.values(value || {});

const screen = (item) => ({
  id: String(item.id),
  name: String(item.name || "").trim(),
  proc: item.proc || "",
});

/** [{id, name, icon, menus: [{id, name, type, icon, screens, groups, count}]}] */
export const normalizeEppMenu = (raw) =>
  toList(raw).map((module) => ({
    id: String(module.id),
    name: String(module.name || "").trim(),
    icon: moduleIcon(module.name),
    menus: toList(module.menus)
      .map((menu) => {
        const isReport = menu.type === "R";
        const screens = isReport ? [] : toList(menu.submenus).map(screen);
        const groups = isReport
          ? toList(menu.submenus).map((group) => ({
              name: String(group.group || "Other").trim(),
              screens: toList(group.items).map(screen),
            }))
          : [];
        return {
          id: String(menu.id),
          name: String(menu.name || "").trim(),
          type: isReport ? "R" : "F",
          icon: menuIcon(menu.name, menu.type),
          screens,
          groups,
          count: isReport
            ? groups.reduce((sum, group) => sum + group.screens.length, 0)
            : screens.length,
        };
      })
      // Report menus last; the others keep their menu order.
      .sort((a, b) => (a.type === "R") - (b.type === "R")),
  }));

/** Every screen with where it sits: {screen, module, menu, group}. */
export const flattenEppMenu = (modules) =>
  modules.flatMap((module) =>
    module.menus.flatMap((menu) =>
      menu.type === "R"
        ? menu.groups.flatMap((group) =>
            group.screens.map((s) => ({
              screen: s,
              module,
              menu,
              group: group.name,
            })),
          )
        : menu.screens.map((s) => ({ screen: s, module, menu, group: null })),
    ),
  );

/** The module the open screen belongs to. */
export const activeModuleId = (modules, pathname) => {
  const screenMatch = pathname.match(/^\/epp\/screen\/([^/]+)/);
  if (screenMatch) {
    const found = flattenEppMenu(modules).find(
      (entry) => entry.screen.id === screenMatch[1],
    );
    return found?.module.id || null;
  }
  return null;
};
