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
  TASK_TRANSFER: {
    SETUP: "/system/getTaskTransferSetup.php",
    TASKS: "/system/getTaskTransferTasks.php",
    SAVE: "/system/saveTaskTransfer.php",
  },
  DATA_EDITABLE: {
    ROWS: "/system/getDataEditableRows.php",
    SAVE: "/system/saveDataEditableRow.php",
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
  TAX_AUTHORITY: {
    SETUP: "/tax/getTaxAuthoritySetup.php",
    GET: "/tax/getTaxAuthority.php",
    CCTRS: "/tax/getTaxAuthorityCctrs.php",
    SAVE: "/tax/saveTaxAuthority.php",
  },
  TAX_SETUP: {
    SETUP: "/tax/getTaxSetup.php",
    ENV: "/tax/getTaxEnv.php",
    CODE: "/tax/getTaxCode.php",
    CCTRS: "/tax/getTaxCctrs.php",
    SAVE: "/tax/saveTaxSetup.php",
    DELETE: "/tax/deleteTaxRow.php",
    SEND: "/tax/sendTaxEnvAuth.php",
  },
  // Item Type, Item Series, Items, Site Items
  ITEM: {
    TYPES: "/item/getItemTypes.php",
    TYPE_SAVE: "/item/saveItemType.php",
    SERIES_SETUP: "/item/getItemSeriesSetup.php",
    SERIES_GET: "/item/getItemSeries.php",
    SERIES_CCTRS: "/item/getItemCctrs.php",
    SERIES_SAVE: "/item/saveItemSeries.php",
    SETUP: "/item/getItemSetup.php",
    SEARCH: "/item/getItems.php",
    GET: "/item/getItem.php",
    SAVE: "/item/saveItem.php",
    SITE_SETUP: "/item/getSiteItemSetup.php",
    SITE_SEARCH: "/item/getSiteItems.php",
    SITE_BOMS: "/item/getSiteItemBoms.php",
    SITE_GET: "/item/getSiteItem.php",
    SITE_SAVE: "/item/saveSiteItem.php",
    SPEC_SAVE: "/item/saveSiteItemSpec.php",
    SPEC_DELETE: "/item/deleteSiteItemSpec.php",
    // Unit of Measure / Packing (?screen=uom|packing)
    CODE_LIST: "/item/getCodeMaster.php",
    CODE_SAVE: "/item/saveCodeMaster.php",
  },
  // System > Data Process > GRN (correction)
  GRN_CORRECTION: {
    SETUP: "/grn/getGrnCorrectionSetup.php",
    GET: "/grn/getGrnCorrection.php",
    SAVE_LINE: "/grn/saveGrnLine.php",
    PROCESS: "/grn/processGrnCorrection.php",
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
