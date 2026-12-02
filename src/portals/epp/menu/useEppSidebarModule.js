import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { activeModuleId } from "./eppMenuData";
import { setSelectedEppModule, useSelectedEppModule } from "./eppModuleStore";

/*
 * The module the sidebar shows: the one picked in the module bar, else the module of the
 * open screen, else the first. Opening a screen of another module switches to it.
 */
export const useEppSidebarModule = (modules) => {
  const { pathname } = useLocation();
  const picked = useSelectedEppModule();
  const pageModuleId = useMemo(
    () => activeModuleId(modules, pathname),
    [modules, pathname],
  );

  useEffect(() => {
    if (pageModuleId) setSelectedEppModule(pageModuleId);
  }, [pageModuleId]);

  return (
    modules.find((m) => m.id === picked) ||
    modules.find((m) => m.id === pageModuleId) ||
    modules[0] ||
    null
  );
};
