/*
 * EPP menu data: getMenu.php returns modules -> menus -> screens. Menus of type "F"
 * list their screens; type "R" (reports) group them by report group. Here it is turned
 * into plain arrays with the app routes each entry opens.
 */

export const EPP_HOME = "/epp/dashboard";

/** "Target Capturing" -> "target-capturing" (the URL part of a module / screen name). */
export const eppSlug = (name) =>
  String(name || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** A screen's page: /epp/<module>/<menu>/<screen>, e.g. /epp/system/masters/target-capturing. */
export const eppScreenPath = (screen) => screen.path;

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

/*
 * Gives every module and menu a slug and every screen its path
 * /epp/<module>/<menu>/<screen> (e.g. /epp/system/masters/target-capturing). A name used
 * twice (two modules, two menus of a module, or two screens of a menu) gets its id added:
 * "-<id>". Report groups are not part of the path.
 */
const withPaths = (modules) => {
  const unique = (slug, id, taken) => {
    const base = slug || "item";
    const name = taken.has(base) ? `${base}-${id}` : base;
    taken.add(name);
    return name;
  };
  const moduleSlugs = new Set();
  return modules.map((module) => {
    const slug = unique(eppSlug(module.name), module.id, moduleSlugs);
    const menuSlugs = new Set();
    return {
      ...module,
      slug,
      menus: module.menus.map((menu) => {
        const menuSlug = unique(eppSlug(menu.name), menu.id, menuSlugs);
        const screenSlugs = new Set();
        const route = (s) => ({
          ...s,
          path: `/epp/${slug}/${menuSlug}/${unique(eppSlug(s.name), s.id, screenSlugs)}`,
        });
        return {
          ...menu,
          slug: menuSlug,
          screens: menu.screens.map(route),
          groups: menu.groups.map((group) => ({ ...group, screens: group.screens.map(route) })),
        };
      }),
    };
  });
};

/** [{id, name, slug, icon, menus: [{id, name, slug, type, icon, screens, groups, count}]}]; screen {id, name, proc, path} */
export const normalizeEppMenu = (raw) =>
  withPaths(toList(raw).map((module) => ({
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
  })));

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
  const found = flattenEppMenu(modules).find((entry) => entry.screen.path === pathname);
  return found?.module.id || null;
};

/** The menu entry {screen, module, menu, group} of a screen path, or undefined. */
export const findEppScreen = (modules, path) => flattenEppMenu(modules).find((entry) => entry.screen.path === path);
