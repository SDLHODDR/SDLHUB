export const HRMS_API = {
  MENU: {
    GET_MENU: "/menu/getMenu.php",
  },

  MAINTAINANCE: {
    CAPABILITIES_GET: "/maintainance/capabilities/getCapabilitiesList.php",
    CAPABILITIES_SAVE: "/maintainance/capabilities/saveCapabilities.php",
    CAPABILITIES_MASTER_SAVE: "/maintainance/capabilities/saveCapabilitiesMaster.php",
    DEPTACTIVITY_DEPTMST_GET: "/maintainance/deptactivities/getDepartmentMaster.php",
    DEPTACTIVITY_FETCH: "/maintainance/deptactivities/getDeptActivitiesList.php",
    DEPTACTIVITY_SAVE: "/maintainance/deptactivities/saveDeptActivities.php",
    DEPARTMENTMASTER_SAVE: "/maintainance/deptactivities/saveDeptMaster.php",
    DEPTACTIVITY_DELETE: "/maintainance/deptactivities/deleteDeptActivities.php",
    POLICY_GET: "/maintainance/policylist/getPoliciesList.php",
    COMPANY_MASTER_GET: "/maintainance/policylist/getCompanyMaster.php",
    DEPARTMENT_MASTER_GET: "/maintainance/policylist/getDepartmentMaster.php",
    DIVISION_MASTER_GET: "/maintainance/policylist/getDivisionMaster.php",
    POLICY_SAVE: "/maintainance/policylist/savePolicies.php",
    POLICY_ASSOCIATIONS: "/maintainance/policylist/getPolicyAssociations.php",
    POLICY_PUBLISH: "/maintainance/policylist/getPolicyPublish.php",
    POLICY_DOC_VIEW: "/maintainance/policylist/viewPolicyDoc.php",
    KRAACTIVITY_GET: "/maintainance/kraactivity/getKRAActivityList.php",
    KRAMASTER: "/maintainance/kraactivity/getKRAMaster.php",
    KRAACTIVITY_SAVE: "/maintainance/kraactivity/saveKRAActivity.php",
    KRAMASTER_SAVE: "/maintainance/kraactivity/saveKRAMaster.php",
    KRAACTIVITY_DELETE: "/maintainance/kraactivity/deleteKRAActivity.php",
    QUESTION_GET: "/maintainance/question/getQuestionList.php",
    QUESTION_SAVE: "/maintainance/question/saveQuestion.php",
    QUESTION_DELETE: "/maintainance/question/deleteQuestion.php",
    QUESTION_GROUPS: "/maintainance/question/getQuestionGroups.php",
    QUESTION_SUBGROUPS: "/maintainance/question/getQuestionSubGroups.php",
    DEPARTMENT: "/department/getDepartments.php",
    DEPT_DESIGNATION_GET: "/department/getDesignationMap.php",
    DEPT_DESIGNATION_SAVE: "/department/saveDesignationMap.php",
    DEPT_DESIGNATION_DELETE: "/department/deleteDesignationMap.php",
    DESIGNATIONS_MASTER: "/department/getDesignations.php",

    JOB_DESCRIPTION_LIST: "/maintainance/jobdescription/getJobDescriptions.php",
    JOB_DESCRIPTION_SAVE: "/maintainance/jobdescription/saveJobDescription.php",
    SEND_FOR_AUTH: "/maintainance/jobdescription/sendForAuth.php",
    JD_DEPT_ACTIVITY_COUNTS: "/maintainance/jobdescription/getJdDeptActivityCounts.php",
    JD_DOC_UPLOAD: "/maintainance/jobdescription/uploadJobDescriptionDoc.php",
    JD_DOC_VIEW: "/maintainance/jobdescription/viewJobDescriptionDoc.php",

    GET_PROFILES: "/maintainance/profilemaintenance/getProfiles.php",
    GET_PROFILE_ACCESS: "/maintainance/profilemaintenance/getProfileAccess.php",
    SAVE_PROFILE_ACCESS: "/maintainance/profilemaintenance/saveProfileAccess.php",

    GET_EMPLOYEES: "/maintainance/employeeaccess/getEmployees.php",
    GET_EMPLOYEE_ACCESS: "/maintainance/employeeaccess/getEmployeeAccess.php",
    SAVE_EMPLOYEE_ACCESS: "/maintainance/employeeaccess/saveEmployeeAccess.php",
    DISABLE_EMPLOYEE_ACCESS: "/maintainance/employeeaccess/disableEmployeeAccess.php",
  },

  DASHBOARD: {
    GET: "/dashboard/getDashboard.php",
  },

  AUTHORIZATION: {
    TASKDATA: "/getAuthorization.php", // GP Info Data
    TASKTABLEDATA: "/getTable.php",
    JOB_DESCRIPTION_AUTHORIZATION: "/authorization/masters/authorizeJobDescription.php",

    GET_FAMILY_DETAILS: "/authorization/masters/authorizeFamilyMember.php",
    PROCESS_FAMILY_DECISION: "/authorization/masters/authorizeFamilyMember.php",

    AUTHORIZE_BANK_DETAILS: "/authorization/masters/authorizeBankDetails.php",

    AUTHORIZE_PERSONAL_INFO: "/authorization/masters/authorizePersonalInfo.php",
    AUTHORIZE_ORGANOGRAM: "/authorization/masters/authorizeOrganogram.php",
  },

  NOTIFICATIONS: {
    LIST: "/notifications/getNotifications.php",
    MARK_READ: "/notifications/markNotificationRead.php",
    MARK_ALL_READ: "/notifications/markAllNotificationsRead.php",
    HISTORY: "/notifications/getNotificationHistory.php", // Notification History page (older notifications)
  },

  MASTERDATA: {
    GET_MASTER_DATA: "/masterdata/master/getMasterData.php",
    GET_MASTER_TABLES: "/masterdata/master/getMasterTables.php",
    SAVE_MASTER_DATA: "/masterdata/master/saveMasterData.php",

    GET_ORGANOGRAM_DATA: "/masterdata/orgonogram/getOrgonogramData.php",
    GET_HRMS_CONFIGS: "/masterdata/orgonogram/getHRMSConfigData.php",

    GET_DIVISION_DOC_MAPPING_DATA: "/masterdata/divisiondocmapping/getDivisionDocumentMapping.php",
    SAVE_DIVISION_DOC_MAPPING: "/masterdata/divisiondocmapping/saveDivisionDocumentMapping.php",
    
    //--------------Organogram-------------------------------------------------------------
    //------------- Tab1 - Organogram ----------------------------------------------------- 
    GET_FIN_ENTITY: "/masterdata/orgonogram/getHRMSFinEntityData.php",
    GET_DESIGNATION: "/masterdata/orgonogram/getHRMSDesignationData.php",
    GET_COMPANY: "/masterdata/orgonogram/getHRMSCompanyData.php",
    GET_DEPARTMENT: "/masterdata/orgonogram/getHRMSDepartmentData.php",
    GET_JD_LABEL: "/masterdata/orgonogram/getHRMSJDLabelData.php",
    GET_DIVISION: "/masterdata/orgonogram/getHRMSDivisionData.php",
    GET_EMPLOYEE_LEVEL: "/masterdata/orgonogram/getHRMSEmployeeLevelData.php",
    GET_ORGANOGRAM_LEVEL: "/masterdata/orgonogram/getHRMSOrgonogramLevelData.php",
    GET_ORGANOGRAM_DETAILS: "/masterdata/orgonogram/getHRMSOrgonogramDetailsData.php",
    SAVE_ORGANOGRAM: "/masterdata/orgonogram/saveOrganogramData.php",
    //------------- Tab2 - Locations ------------------------------------------------------
    GET_ORGANOGRAM_LOCATIONS: "/masterdata/orgonogram/getOrganogramLocations.php",
    SAVE_ORGANOGRAM_LOCATION: "/masterdata/orgonogram/saveOrganogramLocationData.php",
    SAVE_ORGANOGRAM_LOCATION_BULK: "/masterdata/orgonogram/saveOrganogramLocationDataBulk.php",
    GET_ORGANOGRAM_DIVISION: "/masterdata/orgonogram/getOrganogramDivisions.php",
    GET_ORG_GEO_MAPPING_OPTIONS: "/masterdata/orgonogram/getOrgGeoMapping.php",
    GET_ORG_LOC_REPORTING_MANAGER: "/masterdata/orgonogram/getOrgLocReportingMgr.php",
    //--------------Tab3 - Appraisal Level--------------------------------------------------
    GET_ORGANOGRAM_APPR_LEVELS: "/masterdata/orgonogram/getApprLevels.php",
    GET_APPR_LEVEL_OPTIONS: "/masterdata/orgonogram/getApprLevelsOptions.php",
    SAVE_APPR_LEVEL: "/masterdata/orgonogram/saveAppraisalLevel.php",
    SAVE_APPR_LEVEL_ORDER: "/masterdata/orgonogram/saveAppraisalLevelOrder.php",
    //--------------Tab4 - Reproting--------------------------------------------------
    GET_ORG_LOC_REPORTING_ROWS: "/masterdata/orgonogram/getOrgLOCReportingRows.php",
    GET_REPORTING_PARENT_OPTIONS: "/masterdata/orgonogram/getReportingParentOptions.php",
    SAVE_ORG_LOC_REPORTING: "/masterdata/orgonogram/saveOrgLocReporting.php",
    //--------------Tab5 - Allowances--------------------------------------------------
    GET_ORG_LOC_ALLOWANCES: "/masterdata/orgonogram/getOrgAllowances.php",
    GET_ALLOWANCE_OPTIONS: "/masterdata/orgonogram/getOrgAllowanceOptions.php",
    SAVE_ALLOWANCE: "/masterdata/orgonogram/saveOrgAllowance.php",
    DELETE_ALLOWANCE: "/masterdata/orgonogram/deleteOrgAllowance.php",
  },

  JOINING: {
    GET_NEW_EMPLOYEE: "/joining/getNewEmployee.php",
    GET_OFFICE_OPTIONS: "/joining/getNewEmployeeOfficeOptions.php",
    SAVE_NEW_EMPLOYEE: "/joining/saveNewEmployee.php",
    SAVE_OFFICE: "/joining/saveNewEmployeeOffice.php",
    SEND_FOR_AUTH: "/joining/sendNewEmployeeForAuth.php",
    AUTHORIZE: "/authorization/joining/authorizeNewEmployee.php",
    GET_DETAILS: "/joining/getJoiningDetails.php",
    GET_CTC_BREAKUP: "/joining/getJoiningCtcBreakup.php",
    SAVE_DETAIL: "/joining/saveJoiningDetail.php",
    DELETE_DETAIL: "/joining/deleteJoiningDetail.php",
    SUBMIT_TASK: "/joining/submitJoiningTask.php",
    UPLOAD_DOCUMENT: "/joining/uploadJoiningDocument.php",
    VIEW_DOCUMENT: "/joining/viewEmployeeDocument.php",
    GET_APPOINTMENT_LETTER: "/joining/getAppointmentLetter.php",
    GENERATE_APPOINTMENT_REF: "/joining/generateAppointmentLetterReference.php",
    CLOSE_APPOINTMENT_LETTER: "/joining/closeAppointmentLetterTask.php",
    GET_NEW_JOINEES: "/joining/getNewJoinees.php",
    SAVE_NEW_JOINEE: "/joining/saveNewJoinee.php",
    GET_REHIRE_EMPLOYEE: "/joining/getRehireEmployee.php",
    SAVE_REHIRE_EMPLOYEE: "/joining/saveRehireEmployee.php",
    // Employee Code Generation (3) for a recruited candidate.
    GET_CANDIDATE_JOINEE: "/joining/getCandidateJoinee.php",
    CONVERT_CANDIDATE: "/joining/convertCandidateToEmployee.php",
    ACTIVATE_CANDIDATE: "/joining/activateCandidateEmployee.php",
    // Joining Activity (4), Employee Induction (15), Employee Verification (14).
    GET_CHECKLIST: "/joining/getJoiningChecklist.php",
    SAVE_CHECKLIST: "/joining/saveJoiningChecklist.php",
  },

  EMPLOYEE: {
    GET_EMPLOYEES: "/maintainance/employeedata/getEmployees.php",
    // Employee search fields: ?q=<at least 3 characters>&status=active|all, up to 50 matches.
    SEARCH: "/maintainance/employeedata/searchEmployees.php",
    GET_EMPLOYEE_BY_ID: "/maintainance/employeedata/getEmployeeById.php",
    GET_MASTERS: "/maintainance/employeedata/getEmployeeMasters.php",
  },

  REPORTS: {
    GET_TENURE_CHANGE_LIST: "/authorization/tenure/getTenureChangeList.php",
    GET_TENURE_CHANGE_LIST_BY_ID: "/authorization/tenure/getTenureChangeEmp.php",
    FETCH_EMP_CTC_HEADS: "/authorization/tenure/fetchEmpCTCHeads.php",
    SEND_TENURE_CHANGE: "/authorization/tenure/tenureChange.php",
    SAVE_TENURE_CHANGE_ASSESSMENT: "/authorization/tenure/tenureChange.php",
    GET_TENURE_CHANGE_DETAILS: "/authorization/tenure/getTenureChangeDetails.php",
    GENERATE_TENURE_LETTER_REFERENCE: "/authorization/tenure/generateTenureLetterReference.php",

    GET_TENURE_LETTER_DETAILS: "/authorization/tenure/getTenureLetterDetails.php",
    CLOSE_TENURE_PRINT_TASK: "/authorization/tenure/tenureChangeSave.php",
    GET_TENURE_CTC_DETAILS: "/authorization/tenure/tenureCtcChange.php",
    SAVE_TENURE_CTC_CHANGE: "/authorization/tenure/tenureCtcChange.php",
  },

   LOGS:{
    GET_ERROR_LOGS: "/reports/getErrorLogs.php",
  },

  // Reports menu: filter options as JSON, the report itself as a PDF opened in a new tab.
  MENU_REPORTS: {
    GET_OPTIONS: "/reports/getReportOptions.php",
    FOLLOW_UP: "/reports/followUpReport.php",
    JD_MASTER: "/reports/jdMasterReport.php",
    ORGANOGRAM_MASTER: "/reports/orgMasterReport.php",
    TENURE_CHANGE: "/reports/tenureChangeReport.php",
    ORGANOGRAM_HIERARCHY: "/reports/orgHierarchyReport.php",
    ORGANOGRAM_HIERARCHY_TREE: "/reports/getOrgHierarchyTree.php",
    CANDIDATE_TRACKER: "/reports/candidateTrackerReport.php",
    OPEN_POSITIONS: "/reports/openPositionsReport.php",
    REQUISITION_TRACKER: "/reports/requisitionTrackerReport.php",
  },

  EXIT: {
    GET_SEPARATION_REQUESTS: "/separation/getSeparationRequests.php",
    SAVE_SEPARATION_REQUEST: "/separation/saveSeparationRequest.php",
    GET_TASK_DETAILS: "/authorization/exit/getExitTaskDetails.php",
    SAVE_SEPARATION: "/authorization/exit/saveExitSeparation.php",
    SAVE_INTERVIEW: "/authorization/exit/saveExitInterview.php",
    SAVE_ACTIVITY: "/authorization/exit/saveExitActivity.php",
    DEACTIVATE_EMPLOYEE: "/authorization/exit/deactivateExitEmployee.php",
    GENERATE_LETTER_REFERENCE: "/authorization/exit/generateExitLetterReference.php",
    CLOSE_LETTER_TASK: "/authorization/exit/closeExitLetterTask.php",
  },

  RECRUITMENT: {
    GET_CANDIDATES: "/recruitment/getCandidates.php",
    EXPORT_CANDIDATES: "/recruitment/exportCandidates.php",
    GET_CANDIDATE_DETAILS: "/recruitment/getCandidateDetails.php",
    GET_CANDIDATE_FORM: "/recruitment/getCandidateForm.php",
    GET_SCREEN_REMARK: "/recruitment/getScreenRemark.php",
    SAVE_SCREEN_REMARK: "/recruitment/saveScreenRemark.php",
    GET_FOLLOW_UPS: "/recruitment/getFollowUps.php",
    SAVE_FOLLOW_UP: "/recruitment/saveFollowUp.php",
    BLOCK_CANDIDATE: "/recruitment/blockCandidate.php",
    GET_REQUESTS: "/recruitment/getRecruitmentRequests.php",
    GET_ORGANOGRAM_LOCATIONS: "/recruitment/getOrganogramLocations.php",
    SAVE_REQUEST: "/recruitment/saveRecruitmentRequest.php",
    CANCEL_REQUEST: "/recruitment/cancelRecruitmentRequest.php",
    GET_PENDING: "/recruitment/getPendingRecruitments.php",
    GET_TASK: "/recruitment/getRecruitmentTask.php",
    PROCESS_TASK: "/recruitment/processRecruitmentTask.php",
    GET_FLOW_TASK: "/recruitment/getRecruitmentFlowTask.php",
    PROCESS_FLOW_TASK: "/recruitment/processRecruitmentFlowTask.php",
    OFFER_LETTER: "/recruitment/offerLetter.php",
  },

  APPRAISAL: {
    GET_SETUPS: "/appraisal/getAppraisalSetups.php",
    GET_SETUP: "/appraisal/getAppraisalSetup.php",
    GET_SETUP_CHOICES: "/appraisal/getAppraisalSetupChoices.php",
    PROCESS_SETUP: "/appraisal/processAppraisalSetup.php",
    GET_STATUS: "/appraisal/getAppraisalStatus.php",
    GET_FINAL: "/appraisal/getFinalAppraisal.php",
    PROCESS_FINAL: "/appraisal/processFinalAppraisal.php",
    // Employee Appraisal task (46).
    GET_EMPLOYEE_APPRAISAL: "/appraisal/getEmployeeAppraisal.php",
    SAVE_EMPLOYEE_APPRAISAL: "/appraisal/saveEmployeeAppraisal.php",
    // Follow-up tasks: CTC Change / Approval (47/48), Promotion / Auth (49/50), letters (51/52).
    GET_APPRAISAL_CTC: "/appraisal/getAppraisalCtc.php",
    SAVE_APPRAISAL_CTC: "/appraisal/saveAppraisalCtc.php",
    GET_APPRAISAL_PROMOTION: "/appraisal/getAppraisalPromotion.php",
    SAVE_APPRAISAL_PROMOTION: "/appraisal/saveAppraisalPromotion.php",
    GET_APPRAISAL_LETTER: "/appraisal/getAppraisalLetter.php",
    PROCESS_APPRAISAL_LETTER: "/appraisal/processAppraisalLetter.php",
  },
};
