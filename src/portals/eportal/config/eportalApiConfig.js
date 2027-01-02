export const EPORTAL_API = {
  MENU: {
    GET_MENU: "/getMenu.php",
  },
  PAYSLIPS: {
    GET_PAYSLIPS: "/payslips/getPayslips.php",
  },
  DOCUMENTS: {
    GET_DOCUMENTS: "/getDocuments.php",
  },
  POLICIES: {
    GET_POLICIES: "/getPolicies.php",
    GET_ACTIVE_POLICIES: "/getActivePolicies.php",
  },
  HOLIDAYS: {
    GET_HOLIDAYS: "/holidays/getHolidays.php",
    GET_HOLIDAY_RULES: "/holidays/getHolidayRules.php",
  },
  TIMESHEET: {
    GET_DAY: "/timesheet/getTimesheetDay.php",
    GET_MONTH: "/timesheet/getTimesheetMonth.php",
    SAVE_TASK: "/timesheet/saveTimesheetTask.php",
    DELETE_TASK: "/timesheet/deleteTimesheetTask.php",
    SUBMIT: "/timesheet/submitTimesheet.php",
    VIEW_DOCUMENT: "/timesheet/viewTimesheetDocument.php",
    GET_MANAGERS: "/timesheet/getTimesheetManagers.php",
    GET_REPORT: "/timesheet/getTimesheetReport.php",
    EXPORT_REPORT: "/timesheet/exportTimesheetReport.php",
  },
  CONFERENCE_ROOM: {
    GET_CONFERENCE_ROOM_BOOKINGS: "/conference/getConferenceRooms.php",
    GET_BOOKING_DROPDOWN_DATA: "/conference/getBookingDropdownData.php",
    GET_BOOKING_AUTHDROPDOWN_DATA: "/conference/getBookingAuthDropdownData.php",
    CONFERENCE_ACTION: "/conference/conferenceAction.php",
    CONFERENCE_YEARLY: "/conference/getConferenceYearly.php",
    EXPORT_CONFERENCE_BOOKING_DATA: "conference/exportConferenceBookings.php",
    GET_CONFERENCE_ROOM_AVAILABILITY: "/conference/getConferenceRoomAvailability.php",
    GET_CONFERENCE_DAY_BOOKINGS: "/conference/getConferenceDayBookings.php",
    GET_CONFERENCE_SCHEDULE: "/conference/getConferenceSchedule.php", // calendar overview: all rooms, all bookings in a range

    AUTHCBRData: "/conference/authConferenceRooms.php",
    REJECTCBRData: "/conference/authConferenceRooms.php",
  },

  CONFERENCE_ROOM_MAINTAINANCE: {
    GET_CONFERENCE_ROOM_MAINTAINANCE: "/conferenceMaintenance/getConferenceRoomMaintenance.php",
    GET_CONFERENCE_ROOM_FACILITIES: "/conferenceMaintenance/getConferenceRoomFacilities.php", // facilities master (checkboxes)
    SAVE_CONFERENCE_ROOM: "/conferenceMaintenance/saveConferenceRoom.php",
    UPDATE_CONFERENCE_ROOM_STATUS: "/conferenceMaintenance/updateConferenceRoomStatus.php",
  },

  PROFILE_MAINTENANCE: {
    ADD_PROFILE: "/profile/addProfile.php",
    GET_PROFILES: "/profile/getProfiles.php",
    GET_PROFILE_ACCESS: "/profile/getProfileAccess.php",
    SAVE_DASH: "/profile/saveDash.php",
    SAVE_MENU: "/profile/saveMenu.php",
    SAVE_TASK: "/profile/saveTask.php",
    GET_PROFILE_USERS: "/profile/getProfileUsers.php",
    PROFILE_USERS: "/profile/profileUsers.php",
  },
  EMPLOYEE_ACCESS: {
    GET_EMPLOYEE_ACCESS_DROPDOWNS: "/employeeAccess/getEmployeeAccessDropdowns.php",
    GET_EMPLOYEE_ACCESS_DATA: "/employeeAccess/getEmployeeAccessData.php",
    SAVE_EMPLOYEE_PROFILES: "/employeeAccess/saveEmployeeProfiles.php"
  },
  ATTENDANCE: {
    GET_ATTENDANCE: "/getAttendance.php",
  },
  DASHBOARD: {
    ATTENDANCE_LOG: "/dashboard/attendanceLog.php",
    ATTENDANCE_10_DAYS: "/dashboard/attendanceLast10Days.php",
    LEAVE_SUMMARY: "/dashboard/leaveSummary.php",
    WORK_SUMMARY: "/dashboard/workSummary.php",
    BIRTHDAYS: "/dashboard/birthdays.php",
    SEND_BIRTHDAY_WISH: "/dashboard/sendBirthdayWish.php",
    BIRTHDAY_WISHES: "/dashboard/birthdayWishes.php",
    MARK_WISHES_READ: "/dashboard/markWishesRead.php",
    BIRTHDAY_WISH_REACT: "/dashboard/birthdayWishReact.php", // like / unlike / thank a wish received
    ALERTS: "/dashboard/dashboardAlerts.php",
    IT_REMARKS: "/dashboard/itRemarks.php",
    ACCESS_DATA: "/dashboard/getDashboardAccessData.php",
    TEAM_ATTENDANCE: "/dashboard/teamAttendance.php"
  },
  GATEPASS: {
    GPData: "/gatepass/gp_info_sv.php",
    SAVEGPData: "/gatepass/gp_save.php",
    SAVEGPDataAuth: "/gatepass/gp_save.php",
    GET_GP_LIST: "/gatepass/gp_get_list.php",
    SENDAUTHGPData: "/gatepass/gp_auth.php",
    RESENDAUTHGPData: "/gatepass/gp_auth.php",
    AUTHGPData: "/gatepass/gp_svauth.php",
    REJECTGPData: "/gatepass/gp_svauth.php",
    CLOSETASKGPData: "/gatepass/gp_svauth.php",
    // Outdoor Duty Authorization: approve or reject several requests at once.
    AUTH_BULK: "/gatepass/gp_auth_bulk.php",
    // Pending Authorizations: mark several post meeting remarks reviews (task 21) as read.
    REVIEW_READ_BULK: "/gatepass/gp_review_read_bulk.php",
    CLOSEGPData: "/gatepass/gp_save.php",
    // Reports > Outdoor Duty Report: list / details, and the same list as Excel.
    REPORT: "/gatepass/gp_report.php",
    REPORT_EXPORT: "/gatepass/gp_report_export.php",
  },

  TICKETBOOKING: {
    TBData: "/ticketbooking/tb_info_sv.php",
    EDITTBData: "/ticketbooking/tb_save.php",
    EDITTBDataAuth: "/ticketbooking/tb_save.php",
    SAVETBData: "/ticketbooking/tb_save.php",
    SAVETBDataAuth: "/ticketbooking/tb_save.php",
    GET_TB_LIST: "/ticketbooking/tb_get_list.php",
    TB_LIST: "/ticketbooking/tb_list.php",
    SENDAUTHTBData: "/ticketbooking/tb_auth.php",
    RESENDAUTHTBData: "/ticketbooking/tb_auth.php",
    AUTHTBData: "/ticketbooking/tb_svauth.php",
    AUTH_BULK_TB: "/ticketbooking/tb_svauth_bulk.php",
    REJECTTBData: "/ticketbooking/tb_svauth.php",
    CLOSETBData: "/ticketbooking/tb_save.php"
  },

  LEAVEREQUEST: {
    LRData: "/leaverequest/lr_info_sv.php",
    SAVELRData: "/leaverequest/lr_save.php",
    GET_LR_LIST: "/leaverequest/lr_get_list.php",
    LR_LIST: "/leaverequest/lr_list.php",
    AUTHLRData: "/leaverequest/lr_auth.php",
    REJECTLEAVEData: "/leaverequest/lr_auth.php",
    CHECKCLDATA: "/leaverequest/lr_validate.php",
    CHECKOLDATA: "/leaverequest/lr_validate.php",
    // Leaves Authorization: checks per request (list / popup) and bulk approve or reject.
    AUTH_INSIGHTS: "/leaverequest/lr_auth_insights.php",
    AUTH_BULK: "/leaverequest/lr_auth_bulk.php"
  },

  IT_RETURN: {
    GET_INCOME_DATA: "/itreturn/getItReturnData.php", // Get income Data
    GET_DEDUCTION_DATA: "/itreturn/getDeductionData.php", // Get deduction Data
    GET_FORM12B_DATA: "/itreturn/getForm12B.php", // Get form12 B Data
    GET_EXEMPTION_DATA: "/itreturn/getExemptionData.php", // Get exemption Data
    DELETE_EXEMPTION: "/itreturn/deleteExemptionData.php", // Delete exemption Data
    SAVE_REGIME: "/itreturn/saveRegime.php", // Save regime Data
    SAVE_OTHER_INCOME: "/itreturn/saveOtherIncome.php", // Save other income Data
    SAVE_DEDUCTIONS: "/itreturn/saveDeductions.php", // Save deductions Data
    SAVE_EXEMPTIONS: "/itreturn/saveExemptions.php", // Save exemptions Data
    SAVE_FORM_12B: "/itreturn/saveForm12B.php", // Save form 12B Data
    GET_EMPLOYEE_SUMMARY: "/itreturn/getEmployeeSummary.php", // Save employee summary
    GET_CONFIG: "/itreturn//getItReturnConfig.php" // get config params to set the window open for employees for duration
  },
  DOWNLOAD_ITR: {
    GET_EMPLOYEE_DROPDOWN: "/getEmployeeDropdown.php",
    DOWNLOAD_ITR_DOCUMENT: "/downloadDocuments.php", // Download ITR Docs   
    DOWNLOAD_ITR_DECLARAION: "/downloadDeclaration.php", // Download ITR Docs   
  },
  ITR_DOWNLOAD_REPORT: {
    GET_REPORT: "/reports/getItrDownloadReport.php",
    EXPORT_REPORT: "/reports/exportItrDownloadReport.php",
  },
  TELEPHONE_EXTENSION: {
    LIST: "/reports/getTelephoneExtensionList.php",
  },
  POLICY_ENDORSEMENT: {
    GET_ENDORSEMENT_REPORT: "/reports/getPolicyEndorsementReport.php",
    GET_ACCEPTANCE_DETAILS: "/reports/getPolicyAcceptanceDetails.php",
    EXPORT_ACCEPTANCE_REPORT: "/reports/exportPolicyAcceptanceReport.php",
  },
  AUTHORIZATION: {
    TASKDATA: "/getAuthorization.php",
    TASKTABLEDATA: "/getTable.php",
    MY_APPROVALS: "/authorization/myApprovals.php", // dashboard inbox: every open task waiting for me
  },
  DIRECTORY: {
    SEARCH: "/directory/searchEmployees.php", // header quick search: a colleague's extension
  },
  LOGS: {
    GET_ERROR_LOGS: "/reports/getErrorLogs.php",
    VEHICLE_LOG_SUMMARY: "/reports/vehicleLogSummary.php", // km run per car, with checks on the readings
    LOGIN_REPORT: "/reports/loginReport.php", // logins, failed attempts, logouts, password resets
  },
  // Maintenance masters
  MASTERS: {
    THUMB_MACHINES: "/masters/thumbMachines.php",
    VISITORS: "/masters/visitors.php",
    STANDEE_IMAGES: "/masters/standeeImages.php",
    STANDEE_IMAGE: "/masters/standeeImage.php",
    OPTIONS: "/common/getMasterOptions.php", // active rows of one category, for a form dropdown
    // The dates Outdoor Duty / Leave may be applied for (EPT_SYS_PARAM: OD_ / LEAVE_ BACK_DAYS, EXTRA_DATES).
    DATE_WINDOW: "/common/getDateWindow.php",
    DESCRIPTION_MASTERS: "/masters/descriptionMasters.php", // Maintenance > Masters (EPT_MASTER_DATA, by category)
    SYS_PARAMS: "/masters/sysParams.php", // Maintenance > Masters > System Parameters (EPT_SYS_PARAM values)
    PENDING_AUTHORIZATIONS: "/authorization/pendingAuthorizations.php", // admin: every open authorization task
    BROADCAST_MESSAGES: "/masters/broadcastMessages.php", // Maintenance > Broadcast Messages (admin)
    BIRTHDAY_GREETINGS: "/masters/birthdayGreetings.php", // Maintenance > Birthday Greetings (admin)
  },
  // Broadcast popup for the logged-in employee: GET unread, POST { id } = read
  BROADCAST: {
    MY_MESSAGES: "/broadcast/myBroadcasts.php",
  },
  // "Happy Birthday" popup on the employee's birthday: GET greeting or null, POST = thanked
  BIRTHDAY: {
    MY_GREETING: "/birthday/myGreeting.php",
  },
  // My Requests: the employee's own leave, OD, ticket and conference requests and where each stands
  MY_REQUESTS: {
    LIST: "/myrequests/myRequests.php",
  },
  // My Activities > Helpdesk (tickets to a department) and Maintenance > Helpdesk Setup
  GUEST: {
    LIST: "/guest/getGuests.php", // Maintenance > Guest Users: guests + form lists
    SAVE: "/guest/saveGuest.php", // POST { code? (empty = new), name, organisation, ... }
    RESET_PASSWORD: "/guest/resetGuestPassword.php", // POST { code }
  },
  HELPDESK: {
    LIST: "/helpdesk/getHelpdesk.php", // POST { view: mine | queue, from, to }
    TICKET: "/helpdesk/getTicket.php", // POST { id }: details, history, files, allowed steps
    RAISE: "/helpdesk/saveTicket.php", // multipart
    ACTION: "/helpdesk/ticketAction.php", // multipart { id, action, remarks, ... }
    VIEW_DOCUMENT: "/helpdesk/viewTicketDoc.php", // GET ?id=
    SETUP: "/helpdesk/getHelpdeskSetup.php",
    SAVE_DESK: "/helpdesk/saveHelpdeskDesk.php",
  },
}
