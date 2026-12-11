import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* Maintenance masters: Thumb Machine, Visitor, Standee Image. */

export const getThumbMachines = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.THUMB_MACHINES, method: "GET" });

/* { id, name, isNew } */
export const saveThumbMachine = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.THUMB_MACHINES, method: "POST", data: payload });

export const getVisitors = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.VISITORS, method: "GET" });

/* { id?, name, descr, visitDate, fromTime, toTime, status } */
export const saveVisitor = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.VISITORS, method: "POST", data: payload });

export const getStandeeImages = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.STANDEE_IMAGES, method: "GET" });

/* FormData: id?, descr, fromDate, toDate, status, image? */
export const saveStandeeImage = (formData) =>
  eportalRequest({
    url: EPORTAL_API.MASTERS.STANDEE_IMAGES,
    method: "POST",
    data: formData,
    headers: { "Content-Type": "multipart/form-data" },
  });

/* Same-origin image URL for previews (the session cookie goes with it). */
export const standeeImageUrl = (id, version = "") =>
  `${String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "")}/eportal${EPORTAL_API.MASTERS.STANDEE_IMAGE}?id=${encodeURIComponent(id)}${version ? `&v=${encodeURIComponent(version)}` : ""}`;

/* Maintenance > Masters: description-only tables (left list = tables, right = rows). */
export const getDescriptionMasterTables = () =>
  eportalRequest({ url: EPORTAL_API.MASTERS.DESCRIPTION_MASTERS, method: "GET", params: { action: "tables" } });

export const getDescriptionMasterRows = (master) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.DESCRIPTION_MASTERS, method: "GET", params: { master } });

/* { master, id?, description } */
export const saveDescriptionMasterRow = (payload) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.DESCRIPTION_MASTERS, method: "POST", data: { action: "save", ...payload } });

export const deleteDescriptionMasterRow = (master, id) =>
  eportalRequest({ url: EPORTAL_API.MASTERS.DESCRIPTION_MASTERS, method: "POST", data: { action: "delete", master, id } });
