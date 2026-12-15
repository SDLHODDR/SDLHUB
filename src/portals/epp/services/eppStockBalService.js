import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Stock Balance. */

const S = EPP_API.STOCK_BAL;
const get = (params = {}) => eppRequest({ url: S.GET, method: "GET", params });

// { site, newDate, minDate, maxDate, itemSers, locations, bins, accounts, sites, sizes }
export const getStockBal = () => get();

// The site's items of a series -> [{ value, label, unit, loc }]
export const getStockBalItems = (itemSer) => get({ part: "items", itemSer });

// An account's cost centers -> [{ value, label }]
export const getStockBalCctrs = (acct) => get({ part: "cctrs", acct });

// The item's lots at a location on a date -> [{ key, lot, bin, asOn, balance, allocated, rate, mfgDate, expDate }]
export const getStockBalLots = (item, loc, date) => get({ part: "lots", item, loc, date });

// The site's present stock of a series on a date -> [{ key, itemCode, descr, unit, loc, lot, bin, asOn, balance, allocated,
// rate, value, mfgDate, expDate }]
export const getStockBalStock = (itemSer, date) => get({ part: "stock", itemSer, date });

// Adds the quantity to the lot's stock -> { lots }
export const saveStockBal = (form) => eppRequest({ url: S.SAVE, method: "POST", data: form });
