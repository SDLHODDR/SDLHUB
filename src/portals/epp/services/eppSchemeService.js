import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Masters > Scheme (old scheme_master.php, task "scheme"). */

const C = EPP_API.SCHEME;

// { canEdit, site, list, sizes, siteOpts, seriesOpts[, scheme, items, sites] }
export const getScheme = (code = "") => eppRequest({ url: C.GET, method: "GET", params: code ? { code } : {} });

// { itemOpts } of an item series
export const getSchemeSeriesItems = (series) => eppRequest({ url: C.GET, method: "GET", params: { series } });

const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// Each -> { list, scheme, items, sites }
export const saveScheme = (values) => save({ action: "save", ...values });
export const saveSchemeItem = (code, item) => save({ action: "saveItem", code, ...item });
export const deleteSchemeItem = (code, id) => save({ action: "deleteItem", code, id });
export const sendScheme = (code) => save({ action: "send", code });
