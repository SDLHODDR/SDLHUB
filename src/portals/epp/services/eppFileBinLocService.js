import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > File Label > File Bin Location: where the site's bins are kept. */

const L = EPP_API.FILE_BIN_LOC;

// { site, bins: [{ bin, count }], locations: [{ value, label }] }
export const getFileBinLocation = () => eppRequest({ url: L.GET, method: "GET" });

// rows: [{ bin, fromDate, location }] -> same shape as getFileBinLocation, after saving
export const saveFileBinLocation = (rows) => eppRequest({ url: L.SAVE, method: "POST", data: { rows } });
