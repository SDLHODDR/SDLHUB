import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Masters > Cadre Ad Code: AD codes of a pay table + cadre. */

// { canEdit, payTables, cadres }
export const getCadreAdSetup = () => eppRequest({ url: EPP_API.CADRE_AD.SETUP, method: "GET" });

// { payTable, cadre, rows, available }
export const getCadreAds = (payTable, cadre) =>
  eppRequest({ url: EPP_API.CADRE_AD.GET, method: "GET", params: { payTable, cadre } });

// row.id "" = add. Returns the same as getCadreAds.
export const saveCadreAd = (payTable, cadre, row) =>
  eppRequest({ url: EPP_API.CADRE_AD.SAVE, method: "POST", data: { payTable, cadre, row } });

export const deleteCadreAd = (payTable, cadre, id) =>
  eppRequest({ url: EPP_API.CADRE_AD.DELETE, method: "POST", data: { payTable, cadre, id } });

// pair = { fromPayTable, fromCadre, toPayTable, toCadre }. Both return { from: rows, to: rows }.
export const getCadreAdCopy = (pair) => eppRequest({ url: EPP_API.CADRE_AD.COPY_GET, method: "GET", params: pair });

export const copyCadreAd = (pair) => eppRequest({ url: EPP_API.CADRE_AD.COPY, method: "POST", data: pair });
