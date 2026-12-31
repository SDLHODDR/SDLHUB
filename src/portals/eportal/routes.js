import Dashboard from "./components/dashboard/Dashboard";

import ConferenceRoom from "./components/my-activities/ConferenceRoom";
import ItReturn from "./components/my-activities/ItReturn/ItReturn";
import DownloadITRDocs from "./components/my-activities/DownloadITRDocs";
import OutdoorDuty from "./components/my-activities/OutdoorDuty";
import TicketBooking from "./components/my-activities/TicketBooking";
import Leave from "./components/my-activities/Leaves";
import Timesheet from "./components/my-activities/Timesheet";
import Helpdesk from "./components/my-activities/Helpdesk";

import Policies from "./components/policies-documents/Policies";
import HolidayCalendar from "./components/policies-documents/HolidayCalendar";
import MyDocuments from "./components/policies-documents/MyDocuments";

import CompanyPolicies from "./components/maintenance/CompanyPolicies";
import ProfileMaintenance from "./components/maintenance/ProfileMaintenance";
import EmployeeAccess from "./components/maintenance/EmployeeAccess";
import HelpdeskSetup from "./components/maintenance/HelpdeskSetup";
import GuestUsers from "./components/maintenance/GuestUsers";

import DailyAttendanceInfo from "./components/reports/DailyAttendanceInfo";
import ItrDownloadReport from "./components/reports/ItrDownloadReport";
import PolicyEndorsementReport from "./components/reports/PolicyEndorsementReport";
import ViewLogs from "./components/reports/ViewLog";
import TimesheetReport from "./components/reports/TimesheetReport";
import TelephoneExtensionList from "./components/reports/TelephoneExtensionList";
import VehicleLogSummary from "./components/reports/VehicleLogSummary";
import LoginReport from "./components/reports/LoginReport";
import OutdoorDutyReport from "./components/reports/OutdoorDutyReport";

import OutdoorDutyAuthorization from "./authorization/OutdoorDutyAuthorization";
import TicketBookingAuthorization from "./authorization/TicketBookingAuthorization";
import LeavesAuthorization from "./authorization/LeavesAuthorization";
import ConferenceRoomAuthorization from "./authorization/ConferenceRooAuthorization";

import ConferenceRoomMaintenance from "./components/maintenance/ConferenceRoomMaintenance";
import ThumbMachineMaster from "./components/maintenance/masters/ThumbMachineMaster";
import VisitorMaster from "./components/maintenance/masters/VisitorMaster";
import StandeeImageMaster from "./components/maintenance/masters/StandeeImageMaster";
import DescriptionMasters from "./components/maintenance/masters/DescriptionMasters";
import BroadcastMessageMaster from "./components/maintenance/masters/BroadcastMessageMaster";
import BirthdayGreetingMaster from "./components/maintenance/masters/BirthdayGreetingMaster";
import PendingAuthorizations from "./components/maintenance/PendingAuthorizations";
import MyRequests from "./components/my-activities/MyRequests";

import MyProfile from "../../shared/pages/profile/profile"; 
import NotificationHistory from "../../shared/pages/notifications/NotificationHistory";

export const eportalRoutes = [
	{ path: "eportal/dashboard", element: Dashboard, },

	// My Activities
	{ path: "eportal/ticket-booking-req", element: TicketBooking, },
	{ path: "eportal/gatepass", element: OutdoorDuty, },
	{ path: "eportal/leave", element: Leave, },
	{ path: "eportal/conference-room", element: ConferenceRoom, },
	{ path: "eportal/it-return", element: ItReturn, },
	{ path: "eportal/download-itr", element: DownloadITRDocs, },
	{ path: "eportal/timesheet", element: Timesheet, },
	{ path: "eportal/my-requests", element: MyRequests, },
	{ path: "eportal/helpdesk", element: Helpdesk, },

	// Policies & Documents
	{ path: "eportal/my-documents", element: MyDocuments, },
	{ path: "eportal/policies", element: Policies, },
	{ path: "eportal/holiday-calendar", element: HolidayCalendar, },

	// Maintenance
	{ path: "eportal/profile-maintenance", element: ProfileMaintenance, },
	{ path: "eportal/company-policies", element: CompanyPolicies, },
	{ path: "eportal/employee-access", element: EmployeeAccess, },
	{ path: "eportal/conference-room-maintenance", element: ConferenceRoomMaintenance, },
	{ path: "eportal/thumb-machine-master", element: ThumbMachineMaster, },
	{ path: "eportal/visitor-master", element: VisitorMaster, },
	{ path: "eportal/standee-image-master", element: StandeeImageMaster, },
	{ path: "eportal/masters", element: DescriptionMasters, },
	{ path: "eportal/broadcast-messages", element: BroadcastMessageMaster, },
	{ path: "eportal/birthday-greetings", element: BirthdayGreetingMaster, },
	{ path: "eportal/pending-authorizations", element: PendingAuthorizations, },
	{ path: "eportal/helpdesk-setup", element: HelpdeskSetup, },
	{ path: "eportal/guest-users", element: GuestUsers, },

	// Reports
	{ path: "eportal/attendance-info", element: DailyAttendanceInfo, },
	{ path: "eportal/itr-report", element: ItrDownloadReport, },
	{ path: "eportal/policy-endorsement-report", element: PolicyEndorsementReport, },
	{ path: "eportal/view-logs", element: ViewLogs, },
	{ path: "eportal/timesheet-report", element: TimesheetReport, },
	{ path: "eportal/telephone-extension-list", element: TelephoneExtensionList, },
	{ path: "eportal/vehicle-log-summary", element: VehicleLogSummary, },
	{ path: "eportal/login-report", element: LoginReport, },
	{ path: "eportal/outdoor-duty-report", element: OutdoorDutyReport, },

	// Profile
	{ path: "eportal/my-profile", element: MyProfile, },
	// Bell panel > View older notifications (every user, guests too)
	{ path: "eportal/notification-history", element: NotificationHistory, },

	// Authorization
	{ path: "eportal/taskauthorization/109", element: LeavesAuthorization, },
	{ path: "eportal/taskauthorization/346", element: TicketBookingAuthorization, },
	{ path: "eportal/taskauthorization/349", element: OutdoorDutyAuthorization, },
	{ path: "eportal/taskauthorization/21", element: OutdoorDutyAuthorization, },
	{ path: "eportal/taskauthorization/22", element: OutdoorDutyAuthorization, },
	{ path: "eportal/taskauthorization/357", element: ConferenceRoomAuthorization, },
];
