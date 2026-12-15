import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Income Tax Other Heads and Income Tax Verify. */

const T = EPP_API.ITAX;

// { types, rows }
export const getItaxHeads = () => eppRequest({ url: T.HEADS_GET, method: "GET" });
export const saveItaxHead = (values) => eppRequest({ url: T.HEAD_SAVE, method: "POST", data: values });

// { years, fy, rows }
export const getItVerify = (fy = "") => eppRequest({ url: T.VERIFY_GET, method: "GET", params: { fy } });
// action: "remarks" | "verify" -> { row }
export const saveItVerify = (fy, emp, action, remarks) =>
  eppRequest({ url: T.VERIFY_SAVE, method: "POST", data: { fy, emp, action, remarks } });
