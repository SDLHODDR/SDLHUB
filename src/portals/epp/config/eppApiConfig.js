export const EPP_API = {
  MENU: {
    GET: "/getMenu.php",
  },
  CONTEXT: {
    GET: "/context/getEppContext.php",
    SET: "/context/setEppContext.php",
  },
  TASKS: {
    SUMMARY: "/tasks/getEppTasks.php",
    LIST: "/tasks/getEppTaskList.php",
    GET: "/tasks/getEppTask.php",
    DECIDE: "/tasks/decideEppTask.php",
  },
  DASHBOARD: {
    GET: "/dashboard/getEppDashboard.php",
  },
  REF_ID: {
    OPTIONS: "/system/getRefIdOptions.php",
    GET: "/system/getRefIdAcctInst.php",
  },
  DEV_PORTAL: {
    OPTIONS: "/system/getDevPortalOptions.php",
    LIST: "/system/getDevPortalList.php",
    GET: "/system/getDevPortalQuestion.php",
    SAVE: "/system/saveDevPortalQuestion.php",
    ADD_LOG: "/system/addDevPortalLog.php",
    CLOSE: "/system/closeDevPortalQuestion.php",
    DOCUMENT: "/system/viewDevPortalDocument.php",
    REPORT: "/system/getDevPortalReport.php",
  },
  AUDIT_LOG: {
    TABLES: "/system/getAuditTables.php",
    TABLE: "/system/getAuditTable.php",
    SAVE: "/system/saveAuditColumn.php",
    DELETE: "/system/deleteAuditColumn.php",
    CHANGES: "/system/getAuditChanges.php",
  },
  SYS_PARAMS: {
    GET: "/system/getSysParams.php",
    SAVE: "/system/saveSysParam.php",
  },
  REPT_SCHEDULER: {
    LIST: "/system/getReptSchedulers.php",
    GET: "/system/getReptScheduler.php",
    SAVE: "/system/saveReptScheduler.php",
  },
  CODE_TABLE: {
    GET: "/system/getCodeTable.php",
    ROW: "/system/getCodeTableRow.php",
    SAVE: "/system/saveCodeTableRow.php",
    SITE_REGS: "/system/getSiteRegistrations.php",
  },
  CUSTOMER: {
    SETUP: "/vendor/getCustomerSetup.php",
    GET: "/vendor/getCustomer.php",
    OPTIONS: "/vendor/getCustomerOptions.php",
    SAVE: "/vendor/saveCustomer.php",
    DELETE: "/vendor/deleteCustomerRow.php",
  },
  SITE_REGNO: {
    GET: "/system/getSiteRegNos.php",
    SAVE: "/system/saveSiteRegNo.php",
  },
  ACCT_PERIOD: {
    LIST: "/system/getAcctPeriods.php",
    GET: "/system/getAcctPeriod.php",
    SAVE: "/system/saveAcctPeriod.php",
  },
  R4_TARGET: {
    GET: "/system/getR4Targets.php",
    SAVE: "/system/saveR4Target.php",
  },
  MASTERS: {
    TABLES: "/masters/getEppMasterTables.php",
    ROWS: "/masters/getEppMasterRows.php",
    SAVE: "/masters/saveEppMasterRow.php",
  },
};
