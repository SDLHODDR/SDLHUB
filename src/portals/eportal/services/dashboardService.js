import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* ---------------------------
   API CALLS
---------------------------- */

export const getAttendanceLog = (date) =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.ATTENDANCE_LOG,
    method: "GET",
    params: { date },
    dedupe: true,
    fallback: { records: [] },
  });

export const getAttendanceLogOD = (date, empCode) =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.ATTENDANCE_LOG1,
    method: "GET",
    params: { date, emp_code: empCode },
    dedupe: true,
    fallback: { records: [] },
  });

export const getLast10DaysAttendance = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.ATTENDANCE_10_DAYS,
    method: "GET",
    dedupe: true,
    fallback: { records: [] },
  });

export const getLeaveSummary = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.LEAVE_SUMMARY,
    method: "GET",
    dedupe: true,
    fallback: [],
  });

export const getWorkSummary = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.WORK_SUMMARY,
    method: "GET",
    dedupe: true,
    fallback: {},
  });

export const getUpcomingBirthdays = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.BIRTHDAYS,
    method: "GET",
    dedupe: true,
    fallback: {},
  });

/* Send a birthday wish (only on the colleague's birthday, once a year). Throws with the backend message. */
export const sendBirthdayWish = (empCode, message) =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.SEND_BIRTHDAY_WISH,
    method: "POST",
    data: { emp_code: empCode, message },
  });

/* Birthday wishes the logged-in employee received this year. */
export const getBirthdayWishes = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.BIRTHDAY_WISHES,
    method: "GET",
    dedupe: true,
    fallback: { status: false, data: { count: 0, wishes: [] } },
  });

export const getITRemarks = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.IT_REMARKS,
    method: "GET",
    dedupe: true,
    fallback: null,
  });

export const getDashboardAlerts = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.ALERTS,
    method: "GET",
    dedupe: true,
    fallback: {
      alerts: [],
      meetings: [],
    },
  });

export const getDashboardAccessData = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.ACCESS_DATA,
    method: "GET",
    dedupe: true,
    fallback: {
      records: [],
    },
  });

/* Team's day-wise attendance for one month ("YYYY-MM"; previous, current or next). */
export const getTeamAttendance = (month) =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.TEAM_ATTENDANCE,
    method: "GET",
    params: month ? { month } : {},
    dedupe: true,
  });

/* ---------------------------
   DASHBOARD AGGREGATOR
---------------------------- */

export const getDashboardData = async () => {
  const [
    dashAccessData,
    attendanceLog,
    workSummary,
    leaveSummary,
    birthdays,
    itRemarks,
    alertsRes,
  ] = await Promise.all([
    getDashboardAccessData(),
    getAttendanceLog(),
    getWorkSummary(),
    getLeaveSummary(),
    getUpcomingBirthdays(),
    getITRemarks(),
    getDashboardAlerts(),
  ]);

  const alertsData = alertsRes?.data || {};

  return {
    dashAccessData: dashAccessData?.data || {},
    attendanceLog: attendanceLog?.data || {},
    workSummary: workSummary?.data || {},
    leaveSummary: leaveSummary?.data || [],
    birthdays: birthdays?.data || {},
    itRemarks: itRemarks?.data,
    alerts: alertsData?.alerts || [],
    meetings: alertsData?.meetings || [],
    _last10Days: getLast10DaysAttendance().then(
      res => res?.data || []
    ),
  };
};