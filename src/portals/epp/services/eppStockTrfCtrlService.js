import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Stores > Stock Transfer Control (BCS_STOCK_TRANSFER_CTRL): accounts for stock transfers between the company's sites. */

// { canEdit, finEntity, list: [{ id, code, label, siteFrom, siteTo, acctRcp, acctRcpName, cctrRcp, cctrRcpName, acctPay,
// acctPayName, cctrPay, cctrPayName, changedOn, changedBy }], sites, accounts, cctrs }
export const getStockTrfCtrl = () => eppRequest({ url: EPP_API.STOCK_TRF_CTRL.GET, method: "GET" });

// { id?, siteFrom, siteTo, acctRcp, cctrRcp, acctPay, cctrPay } -> { id, list }
export const saveStockTrfCtrl = (values) =>
  eppRequest({ url: EPP_API.STOCK_TRF_CTRL.SAVE, method: "POST", data: values });
