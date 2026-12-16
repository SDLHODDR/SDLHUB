import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* The change log of a master page (logged on System > Masters > Audit Log). */

// screen: the page's menu name ("bank", "edit_state", ...); code "" = every record; tab: the open
// table of Masters / Master Code.
// -> { tabs: [{ table, description, limited, rows: [{ on, by, rowKey, column, oldValue, newValue, operation }] }] }
export const getChangeLog = (screen, code = "", tab = "") =>
  eppRequest({ url: EPP_API.CHANGE_LOG.GET, method: "GET", params: { screen, code, tab } });
