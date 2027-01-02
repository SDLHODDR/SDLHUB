import { eportalRequest } from "../../../shared/services/request";
import { EPORTAL_API } from "../config/eportalApiConfig";

/* ---------------------------
   API CALLS
---------------------------- */

// The user's own punches; with outdoorDutyId, those of that request's employee on the duty date.
export const getAttendanceLog = (date, outdoorDutyId) =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.ATTENDANCE_LOG,
    method: "GET",
    params: { date, od_id: outdoorDutyId },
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

// () the latest balance period; ({ year: 2026 }) that year's; ({ years: 1 }) { years, current } for the year filter
export const getLeaveSummary = (params) =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.LEAVE_SUMMARY,
    method: "GET",
    dedupe: true,
    ...(params ? { params } : {}),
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

// Approvals inbox: every open request waiting for me, oldest first.
export const getMyApprovals = () =>
  eportalRequest({
    url: EPORTAL_API.AUTHORIZATION.MY_APPROVALS,
    method: "GET",
    dedupe: true,
  });

/* ---------------------------
   DASHBOARD AGGREGATOR
---------------------------- */

// One slow or failing widget must not keep the whole dashboard on "Loading":
// each call gets a time limit, and a failed one just leaves its widget empty.
const DASHBOARD_TIMEOUT_MS = 30000;
const withTimeout = (promise) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Dashboard request timed out")), DASHBOARD_TIMEOUT_MS),
    ),
  ]);

export const getDashboardData = async () => {
  const results = await Promise.allSettled(
    [
      getDashboardAccessData(),
      getAttendanceLog(),
      getWorkSummary(),
      getLeaveSummary(),
      getUpcomingBirthdays(),
      getITRemarks(),
      getDashboardAlerts(),
    ].map(withTimeout),
  );

  results.forEach((r) => {
    if (r.status === "rejected") console.warn("Dashboard widget failed:", r.reason);
  });

  const [
    dashAccessData,
    attendanceLog,
    workSummary,
    leaveSummary,
    birthdays,
    itRemarks,
    alertsRes,
  ] = results.map((r) => (r.status === "fulfilled" ? r.value : undefined));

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
    _last10Days: withTimeout(getLast10DaysAttendance())
      .then((res) => res?.data || [])
      .catch(() => []),
  };
};

/* Birthday wishes popup opened: mark my unread wishes as read (header badge -> 0). */
export const markWishesRead = () =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.MARK_WISHES_READ,
    method: "POST",
    data: {},
  });

/* The birthday person likes / unlikes a wish, or says thanks (one reply per wish). */
export const reactToBirthdayWish = (id, action, message = "") =>
  eportalRequest({
    url: EPORTAL_API.DASHBOARD.BIRTHDAY_WISH_REACT,
    method: "POST",
    data: { id, action, message },
  });
