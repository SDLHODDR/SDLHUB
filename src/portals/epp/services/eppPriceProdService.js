import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Sales > Pricelist > Pricelist Prods and Packs (old price_pack.php). */

const P = EPP_API.PRICE_PROD;
const get = (params) => eppRequest({ url: P.GET, method: "GET", params });

// { canEdit, list, categories, trades, sizes[, product, packs] }
export const getPriceProd = (id = "") => get(id ? { id } : {});
// { code }: a new product's suggested code for the category
export const getPriceProdNextCode = (cat) => get({ kind: "nextCode", cat });
// { packCode, packName, sdlItems }: a pack's suggestions for the trade
export const getPricePackDefaults = (id, trade) => get({ kind: "packDefaults", id, trade });
// { sdlItems }: the SDL items for a pack code, plus any item whose code / description has `q` (2+ characters)
export const getPricePackSdlItems = (code, q = "") => get({ kind: "sdlItems", code, ...(q ? { q } : {}) });

const save = (data) => eppRequest({ url: P.SAVE, method: "POST", data });
// Each -> as getPriceProd with the product open
export const savePriceProduct = (id, values) => save({ action: "product", id, ...values });
export const savePricePack = (prodId, pack) => save({ action: "pack", prodId, ...pack });
