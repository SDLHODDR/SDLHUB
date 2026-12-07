import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Inventory masters: Item Type, Item Series, Items, Site Items. Field errors come back in error.data.errors. */

const get = (url, params) => eppRequest({ url, method: "GET", params });
const post = (url, data) => eppRequest({ url, method: "POST", data });

// Item Type: { types: [{ code, descr, status, label }], sizes }
export const getItemTypes = () => get(EPP_API.ITEM.TYPES);
// code "" = new. Returns { code, types }
export const saveItemType = (code, values) => post(EPP_API.ITEM.TYPE_SAVE, { code, values });

// Item Series: { series, options: { accounts, locations, sites }, sizes }
export const getItemSeriesSetup = () => get(EPP_API.ITEM.SERIES_SETUP);
// { code, status, changedOn, changedBy, values, cctr: { CCTR_FIELD: [...] }, sites: { SITE: row } }
export const getItemSeries = (code) => get(EPP_API.ITEM.SERIES_GET, { code });
export const getItemCctrs = (acct) => get(EPP_API.ITEM.SERIES_CCTRS, { acct });
// Returns { series, list }
export const saveItemSeries = (code, values, sites) => post(EPP_API.ITEM.SERIES_SAVE, { code, values, sites });

// Items: { options, sites: [{ code, finEntity }], site, count, sizes }
export const getItemSetup = () => get(EPP_API.ITEM.SETUP);
export const searchItems = (q) => get(EPP_API.ITEM.SEARCH, { q });
// { code, status, itemSer, changedOn, changedBy, values, divisions, sites: { SITE: { series, status, active } } }
export const getItem = (code) => get(EPP_API.ITEM.GET, { code });
// sites: { SITE: ITEM_SER } for the ticked sites. Returns { item }
export const saveItem = (code, values, divisions, sites) => post(EPP_API.ITEM.SAVE, { code, values, divisions, sites });

// Site Items (task = the task id when opened from a task: that task's site)
export const getSiteItemSetup = (task) => get(EPP_API.ITEM.SITE_SETUP, task ? { task } : undefined);
export const searchSiteItems = (q) => get(EPP_API.ITEM.SITE_SEARCH, { q });
export const searchSiteItemBoms = (q) => get(EPP_API.ITEM.SITE_BOMS, { q });
export const getSiteItem = (code, task) => get(EPP_API.ITEM.SITE_GET, task ? { code, task } : { code });
// Returns { item }
export const saveSiteItem = (code, values) => post(EPP_API.ITEM.SITE_SAVE, { code, values });
// id "" = new. Returns { specs }
export const saveSiteItemSpec = (code, id, SPECS, PRINT) => post(EPP_API.ITEM.SPEC_SAVE, { code, id, SPECS, PRINT });
export const deleteSiteItemSpec = (code, id) => post(EPP_API.ITEM.SPEC_DELETE, { code, id });

// Unit of Measure / Packing (screen "uom" | "packing"): { rows: [{ code, label, status, changedOn, changedBy, values }], options, sizes }
export const getCodeMaster = (screen) => get(EPP_API.ITEM.CODE_LIST, { screen });
// code "" = new. Returns { code, rows }
export const saveCodeMaster = (screen, code, values) => post(EPP_API.ITEM.CODE_SAVE, { screen, code, values });
