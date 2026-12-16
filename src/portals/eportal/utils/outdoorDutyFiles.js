import { outdoorDutyDocUrl } from "../../../shared/config/documentPaths";

/*
 * Files attached to the Post Meeting Remarks: [{ name, url }].
 * EPT_EMPLOYEE_GPASS.POST_REMARKS_DOC holds one path, or several separated by "|"
 * (sdlhub-backend api/eportal/gatepass/gp_save.php).
 */
export const outdoorDutyFiles = (requestId, value) =>
  String(value || "")
    .split("|")
    .map((path, index) => ({
      // saved as gatepass_<random>_<original name>: show the original name
      name: path.trim().split("/").pop().replace(/^gatepass_[0-9a-f]{16}_/, ""),
      url: outdoorDutyDocUrl(requestId, index),
    }))
    .filter((file) => file.name);
