import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/*
 * The table view of the Accounts voucher / payment pages (and Op. Balance > Receivables): the site's records of the
 * EPP year, [{ id, date, party, ref, remarks, amount, status, statusText, changedOn, changedBy, changedKey }].
 * kind: jv mv av ip ir nj na bv pv ex (vouchers), mp dp md mc pc (payments), rcv (receivables).
 */
export const getVoucherTable = (kind) =>
  eppRequest({ url: EPP_API.VOUCHER.TABLE_GET, method: "GET", params: { kind } });
