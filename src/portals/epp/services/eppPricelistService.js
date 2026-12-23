import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Pricelist > Pricelist (old pricelist.php). */

const P = EPP_API.PRICELIST;

// { canEdit, list, companies, rateDigits[, pricelist, packs] }
export const getPricelist = (id = "") => eppRequest({ url: P.GET, method: "GET", params: id ? { id } : {} });

// Each -> as getPricelist with the pricelist open
export const savePricelist = (id, values) =>
  eppRequest({ url: P.SAVE, method: "POST", data: { action: "save", id, ...values } });
// rates: { packId: "rate" | "" } (only the changed ones; "" clears a saved rate)
export const savePricelistRates = (id, rates) =>
  eppRequest({ url: P.SAVE, method: "POST", data: { action: "rates", id, rates } });
