import { createElement, Suspense } from "react";
import { useParams } from "react-router-dom";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";
import { useEppMenu } from "../menu/useEppMenu";
import { flattenEppMenu } from "../menu/eppMenuData";
import { eppScreenPage } from "./eppScreens";
import EppScreenPlaceholder from "./EppScreenPlaceholder";

/*
 * /epp/screen/:screenId - opens the screen's page when it is built (eppScreens.js),
 * else "Coming soon". The page gets `entry` {screen, module, menu, group} for its title
 * and breadcrumb. Only screens in the user's menu open.
 */
const EppScreen = () => {
  const { screenId } = useParams();
  const { modules, loading } = useEppMenu();

  if (loading) return <SDLPageLoader />;

  const entry = flattenEppMenu(modules).find((item) => item.screen.id === screenId);
  const Page = entry ? eppScreenPage(entry.screen.proc) : null;

  if (!Page) return <EppScreenPlaceholder />;

  return (
    <Suspense fallback={<SDLPageLoader />}>
      {/* Pages are fixed lazy() modules from eppScreens.js, picked by the screen. */}
      {createElement(Page, { key: screenId, entry })}
    </Suspense>
  );
};

export default EppScreen;
