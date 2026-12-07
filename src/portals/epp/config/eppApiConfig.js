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
  SUPPLIER: {
    SETUP: "/vendor/getSupplierSetup.php",
    GET: "/vendor/getSupplier.php",
    OPTIONS: "/vendor/getSupplierOptions.php",
    SAVE: "/vendor/saveSupplier.php",
  },
  TRANSPORTER: {
    SETUP: "/vendor/getTransporterSetup.php",
    GET: "/vendor/getTransporter.php",
    OPTIONS: "/vendor/getTransporterOptions.php",
    SAVE: "/vendor/saveTransporter.php",
  },
  BANK: {
    SETUP: "/vendor/getBankSetup.php",
    GET: "/vendor/getBank.php",
    OPTIONS: "/vendor/getBankOptions.php",
    SAVE: "/vendor/saveBank.php",
  },
  EMPLOYEE: {
    SETUP: "/employee/getEmployeeSetup.php",
    GET: "/employee/getEmployee.php",
    SAVE: "/employee/saveEmployee.php",
  },
  USERS: {
    SETUP: "/employee/getUserSetup.php",
    GET: "/employee/getUser.php",
    SAVE: "/employee/saveUser.php",
  },
  USER_PROFILES: {
    SETUP: "/employee/getProfileSetup.php",
    GET: "/employee/getProfile.php",
    SAVE: "/employee/saveProfile.php",
    REMOVE_USER: "/employee/removeProfileUser.php",
  },
  TERMS: {
    SETUP: "/terms/getTermSetup.php",
    GET: "/terms/getTerm.php",
    OPTIONS: "/terms/getTermOptions.php",
    SAVE: "/terms/saveTerm.php",
  },
  SALES_PERSON: {
    SETUP: "/vendor/getSalesPersonSetup.php",
    GET: "/vendor/getSalesPerson.php",
    OPTIONS: "/vendor/getSalesPersonOptions.php",
    SAVE: "/vendor/saveSalesPerson.php",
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
