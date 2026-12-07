import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Vendor Master > Supplier. Every save sends the supplier for authorization. */

// { canEdit, suppliers: [{ code, label, status }], options, sizes }
export const getSupplierSetup = () => eppRequest({ url: EPP_API.SUPPLIER.SETUP, method: "GET" });

// { code, status, openTask, basic, cctrAp, cctrAdv, sites, ... }
export const getSupplier = (code) => eppRequest({ url: EPP_API.SUPPLIER.GET, method: "GET", params: { code } });

// kind "cctr" ({ acct }); "items" ({ code, site, itemSer }) the supplier's items;
// "pick" ({ code, site, itemSer }) every item of the site + series with mapped / approved.
export const getSupplierOptions = (kind, params) =>
  eppRequest({ url: EPP_API.SUPPLIER.OPTIONS, method: "GET", params: { kind, ...params } });

// section: basic | site | items. Returns { supplier, suppliers }.
export const saveSupplier = (section, code, row) =>
  eppRequest({ url: EPP_API.SUPPLIER.SAVE, method: "POST", data: { section, code, row } });
