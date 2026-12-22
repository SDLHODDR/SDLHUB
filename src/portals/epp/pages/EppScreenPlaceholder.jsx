import { Link } from "react-router-dom";
import { EPP_HOME } from "../menu/eppMenuData";
import EppPageHeader from "../components/common/EppPageHeader";
import "../menu/eppMenu.css";

/*
 * An EPP screen that is not built in SDL Hub yet. The menu links every screen here
 * (/epp/<module>/<menu>/<screen>) until its page exists. `entry` is the screen's menu entry
 * (none when the path is not in the user's menu).
 */
const EppScreenPlaceholder = ({ entry = null }) => {
  return (
    <>
      <EppPageHeader title={entry?.screen.name || "EPP"} />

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
