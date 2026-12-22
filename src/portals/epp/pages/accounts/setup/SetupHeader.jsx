import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import { EPP_HOME } from "../../../menu/eppMenuData";

/** Title and breadcrumb of a Transaction Setup screen. */
const SetupHeader = ({ entry, title }) => {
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
          { text: entry?.menu.name || "Transaction Setup" },
          { text: pageTitle },
        ]}
      />
    </div>
  );
};

export default SetupHeader;
