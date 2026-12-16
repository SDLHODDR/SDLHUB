import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* Production > Masters > NPD (BCS_NPD_*): new products, their stages and activities, and the owners' progress. */

const N = EPP_API.NPD;

// { site, finents, employees, sizes, list }
export const getNpdSetup = () => eppRequest({ url: N.GET, method: "GET" });
// NPD Viewer: { list (published NPDs the user is a stage viewer of), maxComment }
export const getNpdViewer = () => eppRequest({ url: N.GET, method: "GET", params: { viewer: 1 } });
// One NPD with its stages, activities and progress
export const getNpd = (id) => eppRequest({ url: N.GET, method: "GET", params: { id } });

// { kind: setup | stage | activity, ... } -> { id, itemId, record, list (setup) }
export const saveNpd = (values) => eppRequest({ url: N.SAVE, method: "POST", data: values });

// action: publish | deleteStage | deleteActivity -> { record }
export const npdAction = (id, action, itemId = "") =>
  eppRequest({ url: N.ACTION, method: "POST", data: { id, action, itemId } });

// values: { id, activityId, remarks, percent, names: [a description per file] } -> { record }
export const saveNpdProgress = (values, files) =>
  eppRequest({
    url: N.PROGRESS,
    method: "POST",
    data: toFormData(values, { files }),
    headers: { "Content-Type": "multipart/form-data" },
  });

// A stage viewer's comment on a progress entry -> { record }
export const saveNpdComment = (logId, text) => eppRequest({ url: N.COMMENT, method: "POST", data: { logId, text } });

export const openNpdDoc = (id) => openEppFile(N.DOC, { id });
