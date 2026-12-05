import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* System > Vendor Master > Customer. Every save / delete sends the customer for authorization. */

// { canEdit, customers: [{ code, label, status }], options, sizes }
export const getCustomerSetup = () => eppRequest({ url: EPP_API.CUSTOMER.SETUP, method: "GET" });

// { code, status, openTask, basic, cctrAr, cctrAdv, addresses, sites, emails, links, ... }
export const getCustomer = (code) => eppRequest({ url: EPP_API.CUSTOMER.GET, method: "GET", params: { code } });

// kind "cctr" ({ acct }) -> options; kind "po" | "so" ({ site, itemSer }) -> { parties, itemSers, ordTypes }
export const getCustomerOptions = (kind, params) =>
  eppRequest({ url: EPP_API.CUSTOMER.OPTIONS, method: "GET", params: { kind, ...params } });

// section: basic | address | site | email | link. Returns { customer, customers }.
export const saveCustomer = (section, code, row) =>
  eppRequest({ url: EPP_API.CUSTOMER.SAVE, method: "POST", data: { section, code, row } });

// section: address | email | link. Returns { customer }.
export const deleteCustomerRow = (section, code, id) =>
  eppRequest({ url: EPP_API.CUSTOMER.DELETE, method: "POST", data: { section, code, id } });
