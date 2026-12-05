import { lazy } from "react";

/*
 * EPP screens built in SDL Hub, by the old EPP page each menu entry opens
 * (bcs_submenu.proc, e.g. "master.php"). A menu screen whose page is listed here opens
 * it; every other screen shows "Coming soon". Add new screens here as they are built.
 */
export const EPP_SCREENS = {
  master: lazy(() => import("./system/EppMasters")),
  master_code: lazy(() => import("./system/EppMasterCodes")),
  ref_id_acct_inst: lazy(() => import("./system/EppRefIdAcctInst")),
  audit_log: lazy(() => import("./system/EppAuditLog")),
  development_portal: lazy(() => import("./system/EppDevPortal")),
  edit_sys_params: lazy(() => import("./system/EppSysParams")),
  edit_rept_scheduler: lazy(() => import("./system/EppReptScheduler")),
  edit_state: lazy(() => import("./system/EppState")),
  edit_station: lazy(() => import("./system/EppStation")),
  edit_country: lazy(() => import("./system/EppCountry")),
  edit_currency: lazy(() => import("./system/EppCurrency")),
  edit_tran_ref: lazy(() => import("./system/EppTranRef")),
  edit_distorder_type: lazy(() => import("./system/EppDistOrderType")),
  edit_target_capturing: lazy(() => import("./system/EppTargetCapturing")),
};

/** "master.php?x=1" / "path/master.php" -> "master". */
export const eppProcKey = (proc) =>
  String(proc || "")
    .trim()
    .split(/[?#]/)[0]
    .split("/")
    .pop()
    .replace(/\.php$/i, "")
    .toLowerCase();

export const eppScreenPage = (proc) => EPP_SCREENS[eppProcKey(proc)] || null;
