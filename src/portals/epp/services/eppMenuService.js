import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

// The EPP modules, menus and screens the logged-in user has rights to (getMenu.php).
export const getEppMenu = () =>
  eppRequest({
    url: EPP_API.MENU.GET,
    method: "GET",
    dedupe: true,
  });
