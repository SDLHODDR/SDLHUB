import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { eppScreenPath } from "./eppMenuData";

/*
 * One module's menus as collapsible groups: a menu lists its screens; a report menu
 * lists its report groups, each listing its reports. The menu (and group) holding the
 * open screen starts expanded. onNavigate runs when a screen link is clicked.
 * One open at a time: opening a menu closes the other menus (a report group, the other
 * groups of its menu).
 */
const EppMenuTree = ({ module, onNavigate, openMenuId = null }) => {
  const { pathname } = useLocation();
  // Expanded / collapsed by the user: {key: true | false}; otherwise open if it holds the open screen.
  // openMenuId: a menu to start expanded (picked from the collapsed icon strip).
  const [toggled, setToggled] = useState(() =>
    openMenuId ? { [`m-${openMenuId}`]: true } : {},
  );

  const holdsOpenScreen = (screens) =>
    screens.some((s) => pathname === eppScreenPath(s));
  const isOpen = (key, screens) => toggled[key] ?? holdsOpenScreen(screens);
  // siblings: keys of the menus (or groups) at the same level, closed when this one opens.
  const toggle = (key, screens, siblings) =>
    setToggled((prev) => {
      if (isOpen(key, screens)) return { ...prev, [key]: false };
      const next = { ...prev };
      siblings.forEach((k) => {
        next[k] = false;
      });
      next[key] = true;
      return next;
    });

  const screenLinks = (screens, nested = false) => (
    <ul className={`epp-tree-screens${nested ? " nested" : ""}`}>
      {screens.map((s) => {
        const path = eppScreenPath(s);
        return (
          <li key={s.id}>
            <Link
              to={path}
              className={pathname === path ? "active" : ""}
              onClick={onNavigate}
            >
              <i className="ti ti-point" />
              <span>{s.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <ul className="epp-tree">
      {module.menus.map((menu) => {
        const key = `m-${menu.id}`;
        const allScreens =
          menu.type === "R"
            ? menu.groups.flatMap((g) => g.screens)
            : menu.screens;
        const open = isOpen(key, allScreens);
        return (
          <li key={menu.id} className={open ? "open" : ""}>
            <button
              type="button"
              className={`epp-tree-menu${holdsOpenScreen(allScreens) ? " current" : ""}`}
              onClick={() =>
                toggle(
                  key,
                  allScreens,
                  module.menus.map((m) => `m-${m.id}`),
                )
              }
              aria-expanded={open}
            >
              <i className={menu.icon} />
              <span>{menu.name}</span>
              {menu.type === "R" && (
                <span className="epp-count">{menu.count}</span>
              )}
              <i className="ti ti-chevron-right epp-tree-arrow" />
            </button>

            {open &&
              (menu.type === "R" ? (
                <ul className="epp-tree-groups">
                  {menu.groups.map((group) => {
                    const groupKey = `${key}-${group.name}`;
                    const groupOpen = isOpen(groupKey, group.screens);
                    return (
                      <li key={group.name} className={groupOpen ? "open" : ""}>
                        <button
                          type="button"
                          className="epp-tree-group"
                          onClick={() =>
                            toggle(
                              groupKey,
                              group.screens,
                              menu.groups.map((g) => `${key}-${g.name}`),
                            )
                          }
                          aria-expanded={groupOpen}
                        >
                          <i className="ti ti-folder" />
                          <span>{group.name}</span>
                          <span className="epp-count">
                            {group.screens.length}
                          </span>
                          <i className="ti ti-chevron-right epp-tree-arrow" />
                        </button>
                        {groupOpen && screenLinks(group.screens, true)}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                screenLinks(menu.screens)
              ))}
          </li>
        );
      })}
    </ul>
  );
};

export default EppMenuTree;
