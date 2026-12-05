import { createElement, Suspense } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";
import { useEppMenu } from "../menu/useEppMenu";
import { flattenEppMenu, findEppScreen } from "../menu/eppMenuData";
import { eppScreenPage } from "./eppScreens";
import EppScreenPlaceholder from "./EppScreenPlaceholder";

/*
 * /epp/:moduleSlug/:menuSlug/:screenSlug (e.g. /epp/system/masters/target-capturing) -
 * opens the screen's page when it is built (eppScreens.js),
 * else "Coming soon". The page gets `entry` {screen, module, menu, group} for its title
 * and breadcrumb. Only screens in the user's menu open.
 */
const EppScreen = () => {
  const { moduleSlug, menuSlug, screenSlug } = useParams();
  const { modules, loading } = useEppMenu();

  if (loading) return <SDLPageLoader />;

  const path = `/epp/${moduleSlug}/${menuSlug}/${screenSlug}`;
  const entry = findEppScreen(modules, path);
  const Page = entry ? eppScreenPage(entry.screen.proc) : null;

  if (!Page) return <EppScreenPlaceholder entry={entry} />;

  return (
    <Suspense fallback={<SDLPageLoader />}>
      {/* Pages are fixed lazy() modules from eppScreens.js, picked by the screen. */}
      {createElement(Page, { key: path, entry })}
    </Suspense>
  );
};

/** /epp/screen/:screenId (old links and bookmarks) -> the screen's name path. */
export const EppScreenRedirect = () => {
  const { screenId } = useParams();
  const { search } = useLocation();
  const { modules, loading } = useEppMenu();

  if (loading) return <SDLPageLoader />;

  const entry = flattenEppMenu(modules).find((item) => item.screen.id === screenId);
  if (!entry) return <EppScreenPlaceholder />;
  return <Navigate to={`${entry.screen.path}${search}`} replace />;
};

export default EppScreen;
