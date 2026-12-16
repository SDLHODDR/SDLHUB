import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Dis-Integration. */

const D = EPP_API.DIS_INT;
const get = (params) => eppRequest({ url: D.GET, method: "GET", params });

// { canEdit, site, newDate, minDate, maxDate, itemSers, recs, sizes, rec|null, lines }
export const getDisInt = (id = "", fromTask = false) => get({ id, ...(fromTask ? { task: 1 } : {}) });

// The site's items of a series with approved stock on the date (the quantity in the label) -> [{ value, label }]
export const getDisIntItems = (itemSer, date) => get({ part: "items", itemSer, date });

// An item's lots with approved stock on the date -> { unit, lines }
export const getDisIntLots = (itemSer, item, date) => get({ part: "lots", itemSer, item, date });

// The site's dis-integrations of a month (YYYY-MM)
export const getDisIntMonth = (month) => get({ part: "month", month });

// { tranId?, tranDate, itemSer, itemCode, lots: [{ key, quantity }], rcpDate, rcpLot, rcpQty, send? } -> { rec, lines }
export const saveDisInt = (payload) => eppRequest({ url: D.SAVE, method: "POST", data: payload });
