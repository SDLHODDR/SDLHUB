import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Masters > BOM and BOM (Standard): the same calls, on each page's own endpoints. */

const bomApi = (urls) => {
  const get = (params = {}) => eppRequest({ url: urls.GET, method: "GET", params });
  return {
    // { site, bomEnabled, boms, units, types, reqTypes, tests, sizes } (BOM: + activities, processes, templates)
    getSetup: () => get(),

    // { bom, lines, alts, prods, days, tests, maps }
    getBom: (id) => get({ part: "bom", id }),

    // Every BOM of the site, for the table view
    getRows: () => get({ part: "rows" }),

    // Items matching q, at most 50. kind: main (the BOM's item) | site (its items, by products) | alt (alternatives)
    searchItems: (kind, q, id = "") => get({ part: "items", kind, q, id }),

    // { otherBase }: the item's other base BOM, or ""
    getBase: (item, id = "") => get({ part: "base", item, id }),

    // { bomCode?, itemCode, descr, batchQty, minQty, maxQty, yieldPerc, unit, active, type, base } -> as getBom
    save: (payload) => eppRequest({ url: urls.SAVE, method: "POST", data: payload }),

    // addItem | removeItem | addAlt | removeAlt | addProd | removeProd | addTest | removeTest | saveDays | inherit
    // (BOM: + saveTimes | saveRate | addMap | removeMap | send) -> as getBom
    act: (id, action, payload = {}) =>
      eppRequest({ url: urls.ACTION, method: "POST", data: { ...payload, id, action } }),
  };
};

export const bomMainApi = bomApi(EPP_API.BOM);
export const bomStdApi = bomApi(EPP_API.BOM_STD);
