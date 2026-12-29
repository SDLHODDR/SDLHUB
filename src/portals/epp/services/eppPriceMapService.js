import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Pricelist > Pricelist Company Product Map (old price_cmp_prod_map.php). */

const P = EPP_API.PRICE_MAP;

// { canEdit, list, companies, categories, products, bookSize }
export const getPriceMap = () => eppRequest({ url: P.GET, method: "GET" });

const save = (data) => eppRequest({ url: P.SAVE, method: "POST", data });
// Sets the company's products of the category: { compId, catId, prodCodes, bookRef } -> as getPriceMap + counts
export const savePriceMap = (values) => save({ action: "save", ...values });
export const deletePriceMap = (id) => save({ action: "delete", id });
