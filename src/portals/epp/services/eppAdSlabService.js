import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Masters > AD Slabs. */

// { canEdit, adCodes: [{ code, label }] }
export const getAdSlabSetup = () => eppRequest({ url: EPP_API.AD_SLABS.SETUP, method: "GET" });

// { code, name, slabOption, rows: [{ id, slabNo, EFF_DATE, EXP_DATE, AMOUNT, MIN_BASE_AMT, MAX_BASE_AMT, current }] }
export const getAdSlabs = (code) => eppRequest({ url: EPP_API.AD_SLABS.GET, method: "GET", params: { code } });

// row.id "" = add. Returns the AD code's slabs (as getAdSlabs).
export const saveAdSlab = (code, row) =>
  eppRequest({ url: EPP_API.AD_SLABS.SAVE, method: "POST", data: { code, row } });

export const deleteAdSlab = (code, id) =>
  eppRequest({ url: EPP_API.AD_SLABS.DELETE, method: "POST", data: { code, id } });

// Every slab of every AD code (table view): [{ code (slab ID), adCode, adName, slabNo, EFF_DATE, ..., current }]
export const getAdSlabRows = () => eppRequest({ url: EPP_API.AD_SLABS.ROWS, method: "GET" });
