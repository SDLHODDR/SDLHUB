import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import { EPP_HOME } from "../../../menu/eppMenuData";

/** Title and breadcrumb of an Accounts screen (Transaction Setup unless `menu` says otherwise). */
const SetupHeader = ({ entry, title, menu = "Transaction Setup" }) => {
  const pageTitle = entry?.screen.name || title;
  return (
    <div className="page-header">
      <div className="page-title">
        <h4>{pageTitle}</h4>
      </div>
      <BreadcrumbNav
        items={[
          { text: "Home", link: EPP_HOME },
          { text: entry?.module.name || "Accounts" },
          { text: entry?.menu.name || menu },
          { text: pageTitle },
        ]}
      />
    </div>
  );
};

export default SetupHeader;
