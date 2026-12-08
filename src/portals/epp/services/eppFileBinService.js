import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Bin-Bin Transfer: move file volumes between storage bins. */

const B = EPP_API.FILE_BIN;

// { site, fromBins: [{ value, label, count }], toBins, bin, rows: [{ id, fileName, fileNo, openDate, closeDate, retDate, empCode, empName }] }
export const getFileBinTransfer = (bin = "") =>
  eppRequest({ url: B.GET, method: "GET", params: { bin } });

// -> same shape as getFileBinTransfer, for binFrom after the move
export const transferFileBin = (binFrom, binTo, ids) =>
  eppRequest({
    url: B.TRANSFER,
    method: "POST",
    data: { binFrom, binTo, ids },
  });
