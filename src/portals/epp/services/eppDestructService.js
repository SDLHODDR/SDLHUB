import { eppRequest } from "../../../shared/services/request";
import { eppAPI } from "../../../shared/services/api";
import { downloadFile } from "../../../shared/services/downloadFile";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Destruction Stock. */

const D = EPP_API.DESTRUCT;

// { canEdit, site, newDate, minDate, maxDate, itemSers, adjs, sizes, adj|null, lines }
export const getDestruct = (id = "", fromTask = false) =>
  eppRequest({ url: D.GET, method: "GET", params: { id, ...(fromTask ? { task: 1 } : {}) } });

// The site's destructions of a month (YYYY-MM) -> [{ tranId, date, itemSer, remarks, lines, amount, madeBy, status, statusText }]
export const getDestructMonth = (month) => eppRequest({ url: D.MONTH, method: "GET", params: { month } });

// Without item: { items }; with item: { unit, lots: [{ lot, bin, balance, rate, mrp, mfgDate, expDate, locked,
// quantity, actQty, reason }] }
export const getDestructOptions = (id, item = "") =>
  eppRequest({ url: D.OPTIONS, method: "GET", params: { id, ...(item ? { item } : {}) } });

// { tranId?, tranDate, itemSer, remarks } -> { adj, lines }
export const saveDestruct = (header) => eppRequest({ url: D.SAVE, method: "POST", data: header });

// { id, itemCode, lots: [{ lot, bin, quantity, actQty, reason }] } -> { adj, lines }   (replaces the item's lines)
export const saveDestructLots = (payload) => eppRequest({ url: D.SAVE_LOTS, method: "POST", data: payload });

// action: deleteLine { itemCode, lot, bin } | send
export const destructAction = (action, id, extra = {}) =>
  eppRequest({ url: D.ACTION, method: "POST", data: { action, id, ...extra } });

/* Downloads the destruction's lines as Excel; a JSON error sent back instead becomes the thrown error's message. */
export const exportDestruct = async (id, fromTask = false) => {
  const message = async (blob) => {
    try {
      return JSON.parse(await blob.text())?.message || "";
    } catch {
      return "";
    }
  };
  let response;
  try {
    response = await eppAPI.get(D.EXPORT, { params: { id, ...(fromTask ? { task: 1 } : {}) }, responseType: "blob" });
  } catch (error) {
    const data = error?.response?.data;
    const text = data instanceof Blob ? await message(data) : "";
    throw text ? new Error(text) : error;
  }
  if (response.data?.type?.includes("application/json")) {
    throw new Error((await message(response.data)) || "Unable to export the destruction.");
  }
  downloadFile(response, `${id}.xlsx`);
};
