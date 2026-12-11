import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Purchase > Transaction > Enquiry. */

const E = EPP_API.ENQUIRY;

// { canEdit, site, itemSers, dlvSites, enquiries, enquiry|null, items, suppliers }
export const getEnquiry = (enq = "", fromTask = false) =>
  eppRequest({ url: E.GET, method: "GET", params: { enq, ...(fromTask ? { task: 1 } : {}) } });

// kind "indent" -> [{ itemCode, descr, reqDate, quantity, minQty, maxQty }]; "item" -> [{ value, label }]
export const getEnquiryPick = (enq, kind) => eppRequest({ url: E.PICK, method: "GET", params: { enq, kind } });

// { enqNo?, itemSer, validUpto, siteDlv, remarks } -> { enquiry, items, suppliers }
export const saveEnquiry = (header) => eppRequest({ url: E.SAVE, method: "POST", data: header });

// { enq, from: "indent" | "item", items: [{ itemCode, reqDate, quantity }] } -> { enquiry, items, suppliers }
export const saveEnquiryItems = (payload) => eppRequest({ url: E.SAVE_ITEMS, method: "POST", data: payload });

// action: deleteItem { itemCode } | deleteSupp { id } | send
export const enquiryAction = (action, enq, extra = {}) =>
  eppRequest({ url: E.ACTION, method: "POST", data: { action, enq, ...extra } });

// The site's enquiries of a month (YYYY-MM) -> [{ enqNo, date, itemSer, validUpto, siteDlv, remarks, items, suppliers, status, statusText }]
export const getEnquiryMonth = (month) => eppRequest({ url: E.MONTH, method: "GET", params: { month } });
