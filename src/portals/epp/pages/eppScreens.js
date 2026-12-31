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
  // System > Reports > Error Logs > Application Error Logs (new in SDL Hub: menu proc "app_error_log")
  app_error_log: lazy(() => import("./system/EppErrorLogs")),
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
  // FinEnt Master (the menu may name the old page or an edit_ one).
  acct_period: lazy(() => import("./system/EppAcctPeriod")),
  edit_acct_period: lazy(() => import("./system/EppAcctPeriod")),
  finent: lazy(() => import("./system/EppCompanies")),
  edit_finent: lazy(() => import("./system/EppCompanies")),
  site: lazy(() => import("./system/EppSites")),
  edit_site: lazy(() => import("./system/EppSites")),
  edit_site_regno: lazy(() => import("./system/EppSiteRegNo")),
  // Vendor Master
  customer: lazy(() => import("./vendor/EppCustomer")),
  // Tax Master
  tax_authority: lazy(() => import("./tax/EppTaxAuthority")),
  // Tax Code, Base, Set and Environment in one screen, authorized per environment (the
  // tax_environments task opens edit_tax_environments.php).
  tax_environments: lazy(() => import("./tax/EppTaxSetup")),
  edit_tax_environments: lazy(() => import("./tax/EppTaxSetup")),
  // Accounts > Masters
  accounts: lazy(() => import("./accounts/chart/EppChartOfAccounts")),
  price_list: lazy(() => import("./accounts/priceList/EppPriceList")),
  price_list_special: lazy(() => import("./accounts/priceList/EppSpecialPriceList")),
  derived_price_list: lazy(() => import("./accounts/priceList/EppDerivedPriceList")),
  budgeted_price_list: lazy(() => import("./accounts/priceList/EppBudgetedPriceList")),
  // Accounts > Transaction Setup. Statutory Calendar also opens its "pay_cal" and
  // "pay_cal_payment" tasks; PDC its "pdc" task (Authorize / Reject).
  acct_inst: lazy(() => import("./accounts/setup/EppAcctInst")),
  ibca_pay_ctrl: lazy(() => import("./accounts/setup/EppIbcaPayCtrl")),
  ibca_rcp_ctrl: lazy(() => import("./accounts/setup/EppIbcaRcpCtrl")),
  fund_transfer_ctrl: lazy(() => import("./accounts/setup/EppFundTransferCtrl")),
  pay_calendar: lazy(() => import("./accounts/setup/EppPayCalendar")),
  exp_setup: lazy(() => import("./accounts/setup/EppExpSetup")),
  pdc: lazy(() => import("./accounts/setup/EppPdc")),
  pdcmail: lazy(() => import("./accounts/setup/EppPdcMail")),
  sundrymail: lazy(() => import("./accounts/setup/EppBalConfMail")),
  // Accounts > Op. Balance
  gl_balances: lazy(() => import("./accounts/opbal/EppGlBalance")),
  sundry_opening_bal: lazy(() => import("./accounts/opbal/EppSundryBalance")),
  receivables: lazy(() => import("./accounts/opbal/EppReceivables")),
  paybles: lazy(() => import("./accounts/opbal/EppPayables")),
  // Accounts > Voucher (authorizing / posting stays in the old EPP). Also opens the "journal_voucher" task, read-only.
  journal: lazy(() => import("./accounts/voucher/EppJournalVoucher")),
  // Also open the "misc_voucher_det" / "misc_voucher_adv" tasks, read-only.
  misc_voucher: lazy(() => import("./accounts/voucher/EppMiscVoucher")),
  misc_voucher_adv: lazy(() => import("./accounts/voucher/EppMiscVoucher").then((m) => ({ default: m.EppAdvanceVoucher }))),
  // Also opens the "fund_tran" task, read-only.
  fund_transfer: lazy(() => import("./accounts/voucher/EppFundTransfer")),
  // Also open the "ibca_pay" / "ibca_rcp" tasks, read-only.
  ibca_payable: lazy(() => import("./accounts/voucher/EppIbca")),
  ibca_receivable: lazy(() => import("./accounts/voucher/EppIbca").then((m) => ({ default: m.EppIbcaReceivable }))),
  // Also opens the "jv_netting" task, read-only.
  journal_knowking: lazy(() => import("./accounts/voucher/EppNettingJv")),
  // Also opens the "jv_netting_ac" task, read-only.
  journal_knowking_ac: lazy(() => import("./accounts/voucher/EppNettingJvAc")),
  // Create Voucher / Allowance authorizes at once, as the old pages; the "expense_vouch" / "incentive_vouch" tasks stay in the old EPP.
  sfm_exp_voucher: lazy(() => import("./accounts/voucher/EppSfmVoucher")),
  sfm_incentive_voucher: lazy(() => import("./accounts/voucher/EppSfmVoucher").then((m) => ({ default: m.EppSfmIncentive }))),
  // Confirm authorizes and posts the employees' vouchers at once, as the old page.
  misc_voucher_bulk: lazy(() => import("./accounts/voucher/EppBulkVoucher")),
  po_voucher: lazy(() => import("./accounts/voucher/EppPoVoucher")),
  banktran_log: lazy(() => import("./accounts/voucher/EppBankReco")),
  exp_voucher: lazy(() => import("./accounts/voucher/EppExpenseVoucher")),
  // Accounts > Payment (authorizing / posting stays in the old EPP). Also open the "misc_pay" / "direct_pay" tasks, read-only.
  misc_payment: lazy(() => import("./accounts/payment/EppPaymentVoucher")),
  payment_exp: lazy(() => import("./accounts/payment/EppDirectPayment")),
  // Confirm posts the debit note at once (bcs_gentran DRNPAY), as the old page.
  drcr_notepay: lazy(() => import("./accounts/payment/EppDrCrNotePay")),
  // Misc Debit / Credit Note and Payment Dishonor / Cancel only send for authorization (authorized / posted in the old EPP).
  // Their tasks "misc_dr_note_pay" / "misc_cr_note_pay" / "payment_dishonor" open them too, read-only.
  misc_dr_supplier: lazy(() => import("./accounts/payment/EppMiscNote")),
  misc_cr_supplier: lazy(() => import("./accounts/payment/EppMiscNote").then((m) => ({ default: m.EppMiscCreditNote }))),
  payment_dishonor: lazy(() => import("./accounts/payment/EppPaymentDishonor")),
  payment_salary: lazy(() => import("./accounts/payment/EppSalaryPayment")),
  payment_asonlist: lazy(() => import("./accounts/payment/EppMahapayUpload")),
  // Inventory masters. Site Items also opens the "site_items" task (site_item.php).
  item_type: lazy(() => import("./item/EppItemType")),
  item_series: lazy(() => import("./item/EppItemSeries")),
  item: lazy(() => import("./item/EppItem")),
  site_item: lazy(() => import("./item/EppSiteItem")),
  uom: lazy(() => import("./item/EppUom")),
  packing: lazy(() => import("./item/EppPacking")),
  // Data Process
  grn_correction: lazy(() => import("./grn/EppGrnCorrection")),
  despatch_correction: lazy(() => import("./despatch/EppDespatchCorrection")),
  data_editable: lazy(() => import("./system/EppDataEditable")),
  dynamic_form: lazy(() => import("./system/EppDynamicForm")),
  user_task_trf: lazy(() => import("./system/EppTaskTransfer")),
  supplier: lazy(() => import("./vendor/EppSupplier")),
  transporter: lazy(() => import("./vendor/EppTransporter")),
  bank: lazy(() => import("./vendor/EppBank")),
  sales_person: lazy(() => import("./vendor/EppSalesPerson")),
  employee: lazy(() => import("./employee/EppEmployee")),
  users: lazy(() => import("./employee/EppUsers")),
  user_rights: lazy(() => import("./employee/EppUserProfiles")),
  purchase_terms: lazy(() => import("./terms/EppPurchaseTerms")),
  delivery_terms: lazy(() => import("./terms/EppDeliveryTerms")),
  interest_terms: lazy(() => import("./terms/EppInterestTerms")),
  credit_terms: lazy(() => import("./terms/EppCreditTerms")),
  site_declaration: lazy(() => import("./terms/EppDeclaration")),
  // Admin > Attendance. Leave Balance also opens the "emp_leaves" task (leave_balance.php).
  leave_balance: lazy(() => import("./attendance/EppLeaveBalance")),
  attd_compoff: lazy(() => import("./attendance/EppCompOff")),
  emp_attendance_day: lazy(() => import("./attendance/EppDailyAttendance")),
  emp_attendance: lazy(() => import("./attendance/EppEmployeeAttendance")),
  emp_attendance_leave: lazy(() => import("./attendance/EppFieldLeave")),
  attendance_regularize: lazy(
    () => import("./attendance/EppAttendanceRegularize"),
  ),
  new_year_leaves: lazy(() => import("./attendance/EppNewYearLeaves")),
  attendance: lazy(() => import("./attendance/EppFieldUpload")),
  visitor_log: lazy(() => import("./visitorLog/EppVisitorLog")),
  car_fuel: lazy(() => import("./carFuel/EppCarFuel")),
  inward: lazy(() => import("./inward/EppInward")),
  outward: lazy(() => import("./outward/EppOutward")),
  outward_ref: lazy(() => import("./outwardRef/EppOutwardRef")),
  file_bin_transfer: lazy(() => import("./fileBin/EppFileBinTransfer")),
  file_bin_remove: lazy(() => import("./fileBin/EppFileBinRemove")),
  outstanding_remark: lazy(() => import("./outstandingRemark/EppOutstandingRemark")),
  add_book: lazy(() => import("./addBook/EppAddBook")),
  nominee_mail: lazy(() => import("./nomineeMail/EppNomineeMail")),
  ticket_book: lazy(() => import("./ticketBook/EppTicketBook")),
  ticket_voucher: lazy(() => import("./ticketBook/EppTicketVoucher")),
  // Also opens the "misc_voucher_rev" task (payroll_vouch_rev.php).
  payroll_vouch_rev: lazy(() => import("./payrollRev/EppPayrollVoucherRev")),
  proj_mst: lazy(() => import("./dms/EppDmsSetup")),
  proj_transact: lazy(() => import("./dms/EppDmsTransaction")),
  proj_trandetail: lazy(() => import("./dms/EppDmsTask")),
  insurance_docs: lazy(() => import("./insurance/EppInsuranceDocs")),
  insurance: lazy(() => import("./insurance/EppInsurance")),
  itax_heads_edit: lazy(() => import("./itax/EppItaxHeads")),
  it_verify: lazy(() => import("./itax/EppItVerify")),
  form16_upld: lazy(() => import("./form16/EppForm16")),
  increment_projection: lazy(() => import("./appraisal/EppIncrementProjection")),
  assesmnt: lazy(() => import("./appraisal/EppAssessment")),
  annual_appraisal: lazy(() => import("./appraisal/EppAnnualAppraisal")),
  file_label: lazy(() => import("./fileBin/EppFileLabel")),
  file_transfer: lazy(() => import("./fileBin/EppFileTransfer")),
  file_owner_transfer: lazy(() => import("./fileBin/EppFileOwnerTransfer")),
  file_label_close: lazy(() => import("./fileBin/EppFileClose")),
  file_bin_location: lazy(() => import("./fileBin/EppFileBinLocation")),
  file_bin_discard: lazy(() => import("./fileBin/EppFileDiscard")),
  // The "enquiry" task opens edit_enquiry.php?id=...
  enquiry: lazy(() => import("./purchase/EppEnquiry")),
  edit_enquiry: lazy(() => import("./purchase/EppEnquiry")),
  purchase_order: lazy(() => import("./purchase/po/EppPurchaseOrder")),
  edit_purchase_order: lazy(() => import("./purchase/po/EppPurchaseOrder")),
  purchase_amd: lazy(() => import("./purchase/amd/EppPoAmendment")),
  edit_purchase_amd: lazy(() => import("./purchase/amd/EppPoAmendment")),
  close_purc_order: lazy(() => import("./purchase/close/EppClosePo")),
  po_receipt: lazy(() => import("./purchase/receipt/EppPoReceipt")),
  po_return: lazy(() => import("./purchase/return/EppPoReturn")),
  grn_return: lazy(() => import("./purchase/grnReturn/EppGrnReturn")),
  // Stores > Transaction. The "indent" task opens indent.php (edit_indent kept in case the task master names it).
  indent: lazy(() => import("./stores/indent/EppIndent")),
  edit_indent: lazy(() => import("./stores/indent/EppIndent")),
  // Cancel Indent: cancel authorized, open indents (the menu names edit_cancel_indent.php).
  edit_cancel_indent: lazy(() => import("./stores/indent/EppCancelIndent")),
  // The "co_auth" task opens cons_order.php too.
  cons_order: lazy(() => import("./stores/consOrder/EppConsOrder")),
  // Consumption Return; its "co_isret_conf" task opens edit_cons_order_return.php.
  edit_cons_order_return: lazy(() => import("./stores/consReturn/EppConsReturn")),
  cons_order_return: lazy(() => import("./stores/consReturn/EppConsReturn")),
  cons_return: lazy(() => import("./stores/consReturn/EppConsReturn")),
  // Dis-Integration and its "dis_int_rcp" task.
  edit_dis_integration: lazy(() => import("./stores/disInt/EppDisInt")),
  // Material Gatepass (P-Ret) and its "mat_gpass" task.
  material_gpass: lazy(() => import("./stores/matGpass/EppMatGpass")),
  edit_material_gpass: lazy(() => import("./stores/matGpass/EppMatGpass")),
  // The "ai_conf" task opens adj_issue.php too.
  adj_issue: lazy(() => import("./stores/adjIssue/EppAdjIssue")),
  // The "ar_conf" task opens adj_receipt.php too.
  adj_receipt: lazy(() => import("./stores/adjIssue/EppAdjReceipt")),
  adj_issue_receipt: lazy(() => import("./stores/adjIssue/EppAdjBulk")),
  // The "stock_transfer" task opens stock_transfer_site.php too.
  stock_transfer_site: lazy(() => import("./stores/stockTrf/EppStockTrf")),
  // Allocation Order; the "item_issue" task opens item_issue.php too (issued from there).
  item_issue: lazy(() => import("./stores/allocOrder/EppAllocOrder")),
  // Allocation Issue: confirmed issues of allocation orders, read-only, with their prints.
  item_issue_item: lazy(() => import("./stores/allocOrder/EppAllocIssue")),
  // Stock Bin Transfer: move a lot's stock to another bin.
  stock_bin_transfer: lazy(() => import("./stores/binTrf/EppBinTrf")),
  // Stock Balance: add stock of a lot by hand (the menu names edit_stock_balance.php).
  edit_stock_balance: lazy(() => import("./stores/stockBal/EppStockBal")),
  // Stores > Masters
  stock_transfer_ctrl: lazy(() => import("./stores/stockTrfCtrl/EppStockTrfCtrl")),
  // Destruction Stock; the "stock_destruction" task opens stock_transfer.php too.
  stock_transfer: lazy(() => import("./stores/destruct/EppDestruct")),
  // Production > Masters. BOM; the "bom" task opens it too.
  bom: lazy(() => import("./production/bom/EppBom")),
  edit_bom: lazy(() => import("./production/bom/EppBom")),
  bom_std: lazy(() => import("./production/bom/EppBomStd")),
  edit_bom_std: lazy(() => import("./production/bom/EppBomStd")),
  edit_location: lazy(() => import("./production/EppLocation")),
  bmr_machine_edit: lazy(() => import("./production/bmrMachine/EppBmrMachine")),
  bmr_machine_process_edit: lazy(() => import("./production/bmrProcMap/EppBmrProcMap")),
  bmr_template_edit: lazy(() => import("./production/bmrTemplate/EppBmrTemplate")),
  npd: lazy(() => import("./production/npd/EppNpd")),
  npd_viewer: lazy(() => import("./production/npd/EppNpdViewer")),
  npd_act: lazy(() => import("./production/npd/EppNpdTask")),
  // Production > Transaction. Work Order; its "pnd_wo" task opens it too.
  work_order_mfg: lazy(() => import("./production/workOrder/EppWorkOrder")),
  work_order_pkg: lazy(() => import("./production/workOrder/EppWorkOrderPkg")),
  // Work Order Issue; its tasks "iss_wo" (issue the materials) and "mat_wo" (authorize an issue) open it too.
  work_order_issue: lazy(() => import("./production/woIssue/EppWoIssue")),
  // WO Issue Return; its "mat_wo_ret" task opens it too.
  work_order_issue_return: lazy(() => import("./production/woIssue/EppWoIssueReturn")),
  // Work Order (Contract); its "wo_subcontract" task opens it too.
  subcontrct_wo: lazy(() => import("./production/woContract/EppWoContract")),
  intrm_test: lazy(() => import("./production/interimTest/EppInterimTest")),
  edit_intrm_test_mst: lazy(() => import("./production/itMaster/EppItMaster")),
  // QA > Masters
  quality_specs: lazy(() => import("./qa/qualitySpec/EppQualitySpec")),
  edit_quality_specs: lazy(() => import("./qa/qualitySpec/EppQualitySpec")),
  qc_table: lazy(() => import("./qa/qcTable/EppQcTable")),
  edit_qc_table: lazy(() => import("./qa/qcTable/EppQcTable")),
  qc_specification: lazy(() => import("./qa/itemSpec/EppItemSpec")),
  qc_spec_item: lazy(() => import("./qa/qcSpecItem/EppQcSpecItem")),
  // QA > Transaction > QC Order; its tasks "qc_order" (QC's results) and "qc_conf" (authorize) open it too.
  qc_order: lazy(() => import("./qa/qcOrder/EppQcOrder")),
  // QA > Transaction > PDO Entry (old pdo_epp_edit.php); its tasks "pdo_hcs", "pdo_qc", "pdo_mkt" open it too.
  pdo_epp_edit: lazy(() => import("./qa/pdo/EppPdo")),
  // Sales > Masters > S4 Data (menu edit_s4_data.php; old s4_data.php)
  edit_s4_data: lazy(() => import("./sales/s4Data/EppS4Data")),
  // Sales > Masters > Scheme; its task "scheme" (PROG_URL scheme_master.php) opens it too.
  scheme_master: lazy(() => import("./sales/scheme/EppScheme")),
  // Sales > Transaction > Sales Order; its task "soposo" (PROG_URL sales_order_po.php) opens it too.
  sales_order_po: lazy(() => import("./sales/salesOrder/EppSalesOrder")),
  // Sales > Transaction > Sales Forecast; its task "sf" (PROG_URL salesforecast.php) opens it too.
  salesforecast: lazy(() => import("./sales/forecast/EppSalesForecast")),
  // Sales > Transaction > SO Despatch; its task "sales_despatch" (PROG_URL so_despatch.php) opens it too.
  so_despatch: lazy(() => import("./sales/soDespatch/EppSoDespatch")),
  // Sales > Transaction > Retail Sales (no task: it posts straight away)
  sales_order_retail: lazy(() => import("./sales/retail/EppRetailSales")),
  // Sales > Transaction > Retail Sales Order (bulk entry of web orders; no task)
  retail_order: lazy(() => import("./sales/retail/EppRetailOrder")),
  // Sales > Transaction > Sale Return; its task "sale_return" (PROG_URL so_return.php) opens it too.
  so_return: lazy(() => import("./sales/saleReturn/EppSaleReturn")),
  // Sales > Transaction > SO Amendment; its task "so_amd" (PROG_URL so_amd.php) opens it too.
  so_amd: lazy(() => import("./sales/soAmd/EppSoAmendment")),
  // Sales > Transaction > Claims; its tasks stk_claim / stk_claim_item / stk_claim_item_conf / stk_claim_cr_note
  // (PROG_URL claims.php) open it too.
  claims: lazy(() => import("./sales/claims/EppClaims")),
  // Sales > Transaction > Claims - Expired: closed claims' Expired items (no task).
  claims_exp: lazy(() => import("./sales/claims/EppClaimsExpired")),
  // Sales > Pricelist > Pricelist (no task).
  pricelist: lazy(() => import("./sales/pricelist/EppPricelist")),
  price_cat: lazy(() => import("./sales/pricelist/EppPriceCategory")),
  price_trade: lazy(() => import("./sales/pricelist/EppPriceTrade")),
  price_pack: lazy(() => import("./sales/pricelist/EppPriceProd")),
  price_cmp_prod_map: lazy(() => import("./sales/pricelist/EppPriceMap")),
  list_payment: lazy(() => import("./accounts/lists/EppPaymentList")),
  budget_groups: lazy(() => import("./accounts/budget/EppBudgetGroups")),
  asset_location: lazy(() => import("./accounts/asset/EppAssetLocation")),
  depr_item_groups: lazy(() => import("./accounts/asset/EppDeprItemGroups")),
  // Accounts > Asset > Add Asset; its tasks "add_asset" (GRN of item series AS) and "add_asset_conf" open it too.
  asset_add: lazy(() => import("./accounts/asset/EppAssetAdd")),
  // Accounts > Asset > Asset Register; its task "asset_register" opens it too.
  asset_register: lazy(() => import("./accounts/asset/EppAssetRegister")),
  // Accounts > Asset > Asset Install (no task).
  asset_install: lazy(() => import("./accounts/asset/EppAssetInstall")),
  // Accounts > Asset > Asset Sales (no task).
  asset_sales: lazy(() => import("./accounts/asset/EppAssetSale")),
  // Accounts > Receipt > Receipt; its "receipt" task opens it read-only (authorized in the old EPP).
  receipt: lazy(() => import("./accounts/receipt/EppReceipt")),
  // Accounts > Receipt > Misc Receipt; its "misc_receipt" task opens it read-only (authorized in the old EPP).
  misc_receipt: lazy(() => import("./accounts/receipt/EppMiscReceipt")),
  // Accounts > Receipt > Other Receipt; its "other_receipt" task opens it read-only (authorized in the old EPP).
  misc_receipt_other: lazy(() => import("./accounts/receipt/EppOtherReceipt")),
  // Accounts > Receipt > Receipt Dishonour; its "recp_dishnr" task opens it read-only (authorized in the old EPP).
  receipt_dishnr: lazy(() => import("./accounts/receipt/EppReceiptDishonour")),
  misc_cr_customer: lazy(() => import("./accounts/receipt/EppMiscCrNote")),
  misc_dr_customer: lazy(() => import("./accounts/receipt/EppMiscDrNote")),
  drcr_notercp: lazy(() => import("./accounts/receipt/EppDrcrNoteList")),
  // Sales > Transaction > Sale Return (Retail Sales); no task.
  so_return_retail: lazy(() => import("./sales/retailReturn/EppRetailReturn")),
  // Sales > Transaction > Bluedart Remittance (CSV upload); no task.
  remmitance_bluedart_upld: lazy(() => import("./sales/remittance/EppBluedartRemit")),
  // Sales > Transaction > CCAvenue Remittance (CSV upload); no task.
  remmitance_ccavenue_upld: lazy(() => import("./sales/remittance/EppCcavenueRemit")),
  // Sales > Transaction > Shiprocket Remittance (CSV upload by admins + report); no task.
  remmitance_shiprocket_upld: lazy(() => import("./sales/remittance/EppShiprocketRemit")),
  // Sales > Transaction > SO Close; no task.
  close_sales_order: lazy(() => import("./sales/closeSo/EppCloseSo")),
  // Sales > Transaction > Change Dispatch Date / Change Order Date (no task)
  so_change_disp_date: lazy(() => import("./sales/changeDate/EppChangeDispDate")),
  so_change_order_date: lazy(() => import("./sales/changeDate/EppChangeOrderDate")),
  // QA > Maintenance > Instrument (no old page)
  instrument: lazy(() => import("./qa/instrument/EppInstrument")),
  // QA > Maintenance > Calibration Test; its task "qc_instr_cal_test" (PROG_URL instrument_cal_test.php) opens it too.
  instrument_cal_test: lazy(() => import("./qa/instrumentTest/EppCalibrationTest")),
  // QA > Maintenance > Maintenance Test; its task "qc_instr_maint_test" (PROG_URL instrument_maint_test.php) opens it too.
  instrument_maint_test: lazy(() => import("./qa/instrumentTest/EppMaintenanceTest")),
  adhoc_issue_req: lazy(() => import("./production/adhocReq/EppAdhocReq")),
  work_order_receipt: lazy(() => import("./production/woReceipt/EppWoReceipt")),
  mrp_calc: lazy(() => import("./production/mrpCalc/EppMrpCalc")),
  edit_production_plan: lazy(() => import("./production/prodPlan/EppProdPlan")),
  close_work_order: lazy(() => import("./production/closeWo/EppCloseWo")),
  // Admin > Masters
  allow_dedctn: lazy(() => import("./admin/EppAdCode")),
  ad_slabs: lazy(() => import("./admin/EppAdSlabs")),
  cadre_allw_dedn: lazy(() => import("./admin/EppCadreAdCode")),
  grade: lazy(() => import("./admin/EppGrade")),
  leaves: lazy(() => import("./admin/EppLeave")),
  holiday_cal: lazy(() => import("./admin/EppHolidayCalendar")),
  holiday: lazy(() => import("./admin/EppHolidayRules")),
  it_return_setup: lazy(() => import("./admin/EppItReturnSetup")),
  emp_shift_rota: lazy(() => import("./admin/EppShiftRota")),
  loan_schemes: lazy(() => import("./admin/EppLoanSchemes")),
  // Admin > Payroll. Also opens the "emp_ad" task (employee_ad.php).
  employee_ad: lazy(() => import("./payroll/EppSalaryStructure")),
  // Also opens the "loans" task (loans.php).
  loans: lazy(() => import("./payroll/EppLoans")),
  upload_adcode_data: lazy(() => import("./payroll/EppMonthAdUpload")),
  // Also opens the "month_ad" task (emp_month_ad.php).
  emp_month_ad: lazy(() => import("./payroll/EppMonthlyAd")),
  pf_contribution: lazy(() => import("./payroll/EppPfCalculation")),
  emp_attd_del: lazy(() => import("./payroll/EppAttdPayrollDelete")),
  // Admin > Payroll Process.
  attd_summery: lazy(() => import("./payroll/EppAttdCalculation")),
  salary_cal: lazy(() => import("./payroll/EppSalaryCalculation")),
  salary_voucher: lazy(() => import("./payroll/EppSalaryVoucher")),
  yearly_process: lazy(() => import("./payroll/EppYearlyProcess")),
  payslip_gen: lazy(() => import("./payroll/EppPayslipGenerate")),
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
