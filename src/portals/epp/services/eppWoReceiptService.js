import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Production > Transaction > Work Order Receipt (old work_order_receipt.php). */

const C = EPP_API.WO_RECEIPT;
const get = (params) => eppRequest({ url: C.GET, method: "GET", params });
const save = (data) => eppRequest({ url: C.SAVE, method: "POST", data });

// { canEdit, minDate, maxDate, receipts, lotMax, view|null }; id: a receipt (view), task: a "rec_wo" / "conf_rec_wo" task
export const getWoReceipt = ({ id = "", task = "" } = {}) => get({ ...(id ? { id } : {}), ...(task ? { task } : {}) });

// The site's receipts of a month (YYYY-MM)
export const getWoReceiptMonth = (month) => get({ month });

// From the "rec_wo" task -> { view, task }
export const saveWoReceipt = (task, { date, lotNo, quantity }) => save({ action: "save", task, date, lotNo, quantity });
export const sendWoReceipt = (task) => save({ action: "send", task });

// From the "conf_rec_wo" task: Partial (final = false) or Final Receipt -> { view, task }
export const receiveWoReceipt = (task, final) => save({ action: "receive", task, final });
