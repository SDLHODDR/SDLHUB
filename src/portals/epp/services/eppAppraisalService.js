import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile } from "./eppFileOpen";

/* Admin > Transaction > Annual Appraisal, Assessment Form and Annual Appraisal Form. */

const A = EPP_API.APPRAISAL;

// No site: { year, role, labels, groups }; site + group: { rows }
export const getIncrementProjection = (site = "", group = "") =>
  eppRequest({ url: A.INC_GET, method: "GET", params: { site, group } });
export const saveIncrementProjection = (site, group, submit, rows) =>
  eppRequest({ url: A.INC_SAVE, method: "POST", data: { site, group, submit, rows } });

// { year, sites } / { groups } / { depts } / { rows }, by how much is chosen
export const getAssessment = (site = "", group = "", dept = "") =>
  eppRequest({ url: A.ASM_GET, method: "GET", params: { site, group, dept } });
export const printAssessment = (emp) => openEppFile(A.ASM_PRINT, { emp });

// No emp: { year, reports }; emp: { info, history, attendance, attributes }
export const getAnnualAppraisal = (emp = "") => eppRequest({ url: A.FORM_GET, method: "GET", params: { emp } });
