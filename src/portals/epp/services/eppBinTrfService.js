import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Transaction > Stock Bin Transfer. */

const B = EPP_API.STOCK_BIN_TRF;

// { canEdit, letters, bins, pending, rows: [{ itemCode, descr, unit, lot, bin, balance, newBin, qty }] }
export const getBinTrf = (letter = "") => eppRequest({ url: B.GET, method: "GET", params: { letter } });

// { letter, moves: [{ itemCode, lot, bin, newBin, qty }] } -> as getBinTrf; bad rows: errors { "item|lot|bin": message }
export const saveBinTrf = (payload) => eppRequest({ url: B.SAVE, method: "POST", data: payload });

// { letter } -> as getBinTrf (posts every saved move of the site)
export const confirmBinTrf = (letter) => eppRequest({ url: B.CONFIRM, method: "POST", data: { letter } });
