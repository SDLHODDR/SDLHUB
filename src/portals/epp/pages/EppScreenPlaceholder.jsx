import { Link, useParams } from "react-router-dom";
import BreadcrumbNav from "../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";
import { useEppMenu } from "../menu/useEppMenu";
import { EPP_HOME, flattenEppMenu } from "../menu/eppMenuData";
import "../menu/eppMenu.css";

/*
 * An EPP screen that is not built in SDL Hub yet. The menu links every screen here
 * (/epp/screen/:screenId) until its page exists.
 */
const EppScreenPlaceholder = () => {
  const { screenId } = useParams();
  const { modules, loading } = useEppMenu();

  if (loading) return <SDLPageLoader />;

  const entry = flattenEppMenu(modules).find((item) => item.screen.id === screenId);

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{entry?.screen.name || "EPP"}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            ...(entry
              ? [
                  { text: entry.module.name },
                  { text: entry.menu.name },
                  { text: entry.screen.name },
                ]
              : []),
          ]}
        />
      </div>

      <div className="card">
        <div className="epp-soon">
          <i className="ti ti-hammer" />
          {entry ? (
            <>
              <h5>Coming soon</h5>
              <p>
                <strong>{entry.screen.name}</strong> ({entry.module.name} / {entry.menu.name}
                {entry.group ? ` / ${entry.group}` : ""}) is being moved to the new EPP. Until then, please use it in
                the old EPP.
              </p>
            </>
          ) : (
            <>
              <h5>Screen not found</h5>
              <p>This screen doesn't exist, or you don't have access to it.</p>
            </>
          )}
          <Link to={EPP_HOME} className="btn btn-primary">
            Back to dashboard
          </Link>
        </div>
      </div>
    </>
  );
};

export default EppScreenPlaceholder;
