import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* Admin > Transaction > DMS Setup, DMS Transaction and the DMS task. */

const D = EPP_API.DMS;

// { list, options: {sites, profiles}, owners, record }
export const getDmsSetup = (id = "") => eppRequest({ url: D.SETUP_GET, method: "GET", params: { id } });
export const getDmsOwners = (profile) =>
  eppRequest({ url: D.SETUP_GET, method: "GET", params: { kind: "owners", profile } });
export const saveDmsSetup = (data) => eppRequest({ url: D.SETUP_SAVE, method: "POST", data });
export const saveDmsStage = (data) => eppRequest({ url: D.STAGE_SAVE, method: "POST", data });

// { list, projects, employees, record }
export const getDmsTran = (id = "") => eppRequest({ url: D.TRAN_GET, method: "GET", params: { id } });
export const getDmsStageLog = (id, stage) =>
  eppRequest({ url: D.TRAN_GET, method: "GET", params: { kind: "log", id, stage } });
export const saveDmsTran = (data) => eppRequest({ url: D.TRAN_SAVE, method: "POST", data });
export const saveDmsTranStages = (id, rows) => eppRequest({ url: D.TRAN_STAGES, method: "POST", data: { id, rows } });
export const dmsTranAction = (id, action) => eppRequest({ url: D.TRAN_ACTION, method: "POST", data: { id, action } });
export const openDmsDoc = (id) => openEppFile(D.DOC_VIEW, { id });

// DMS task (one stage of a run, opened from its task): { record }
export const getDmsTask = (id) => eppRequest({ url: D.TASK_GET, method: "GET", params: { id } });
export const saveDmsTaskLog = (id, values, files) =>
  eppRequest({
    url: D.TASK_SAVE,
    method: "POST",
    data: toFormData({ id, ...values }, { DOC_URL: files }),
    headers: { "Content-Type": "multipart/form-data" },
  });
export const deleteDmsTaskDoc = (id, docId) =>
  eppRequest({ url: D.TASK_SAVE, method: "POST", data: { id, action: "deleteDoc", docId } });
