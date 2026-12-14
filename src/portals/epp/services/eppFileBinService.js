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

/* Admin > Transaction > Remove BIN File: take file volumes out of their bin. */

// { site, bins: [{ value, label, count }], bin, rows: [same rows as getFileBinTransfer] }
export const getFileBinRemove = (bin = "") =>
  eppRequest({ url: B.REMOVE_GET, method: "GET", params: { bin } });

// -> same shape as getFileBinRemove, for the bin after the removal
export const removeFileBin = (bin, ids) =>
  eppRequest({
    url: B.REMOVE,
    method: "POST",
    data: { bin, ids },
  });
