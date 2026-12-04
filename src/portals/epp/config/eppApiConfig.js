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
  },
  MASTERS: {
    TABLES: "/masters/getEppMasterTables.php",
    ROWS: "/masters/getEppMasterRows.php",
    SAVE: "/masters/saveEppMasterRow.php",
  },
};
