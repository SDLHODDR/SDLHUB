import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Attendance: Leave Balance, Credit Comp Off, Daily Attendance. Dates are ISO (YYYY-MM-DD). */

const A = EPP_API.ATTENDANCE;
const get = (url, params) => eppRequest({ url, method: "GET", params });
const post = (url, data) => eppRequest({ url, method: "POST", data });

// screen: "leave_balance" | "compoff". { employees: [{ value, label }] }
export const getAttendanceEmployees = (screen, site) => get(A.EMPLOYEES, { screen, site });

// { sites, employees, leaveCodes, employee, siteEmployees, rows, taskId }
export const getLeaveBalance = (emp) => get(A.LEAVE_BALANCE, emp ? { emp } : {});
// { id, emp, lveCode, availDays, effDate, uptoDate } -> { employee, rows, taskId, saved }
export const saveLeaveBalance = (data) => post(A.LEAVE_BALANCE_SAVE, data);
export const deleteLeaveBalance = (id, emp) => post(A.LEAVE_BALANCE_DELETE, { id, emp });
export const submitLeaveBalance = (emp, taskId) => post(A.LEAVE_BALANCE_SUBMIT, { emp, taskId });

// { sites, employees, days, window, employee, siteEmployees, rows }
export const getCompOff = (emp) => get(A.COMP_OFF, emp ? { emp } : {});
// { id, emp, date, days, remarks } -> { employee, rows, employees, saved }
export const saveCompOff = (data) => post(A.COMP_OFF_SAVE, data);
export const deleteCompOff = (id, emp) => post(A.COMP_OFF_DELETE, { id, emp });
export const confirmCompOff = (id, emp) => post(A.COMP_OFF_CONFIRM, { id, emp });

// { sites, groups: [{ value, label, access }], shifts, yesterday }
export const getDailyAttendanceSetup = (site, date) => get(A.DAY_SETUP, { site: site || "", date: date || "" });
// { date, site, group, access, depts: [{ dept, deptName, rows }], count }
export const getDailyAttendance = (site, date, group) => get(A.DAY, { site, date, group });
// Popups (screen: "day" | "emp" | "fieldleave"). { screen, emp, date, inTime, outTime, shift }
export const saveDailyAttendance = (data) => post(A.DAY_SAVE, data);
export const deleteDailyAttendance = (screen, emp, date) => post(A.DAY_DELETE, { screen, emp, date });

// kind: "leave" | "regl" | "tour" | "balance" (with code)
export const getAttendancePopup = (screen, kind, emp, date, code) =>
  get(A.POPUP, { screen, kind, emp, date, ...(code ? { code } : {}) });
// { screen, emp, lveCode, fr, to, dayType, remarks }
export const saveAttendanceLeave = (data) => post(A.LEAVE_SAVE, data);
export const deleteAttendanceLeave = (screen, emp, fr, to) => post(A.LEAVE_DELETE, { screen, emp, fr, to });
// { screen, emp, date, fr, to, regType, attdType, totTime, remarks }
export const saveAttendanceRegularize = (data) => post(A.REGL_SAVE, data);
export const deleteAttendanceRegularize = (screen, emp, fr, to) => post(A.REGL_DELETE, { screen, emp, fr, to });
// { screen, emp, fr, to, remarks }
export const saveAttendanceTour = (data) => post(A.TOUR_SAVE, data);
export const deleteAttendanceTour = (screen, emp, date) => post(A.TOUR_DELETE, { screen, emp, date });

// Employee Attendance: { months, current, sites, find, depts, employees }
export const getEmployeeAttendanceSetup = (params = {}) => get(A.EMP_SETUP, params);
// { prd, monthLabel, prev, next, employee, shift, access, rows }
export const getEmployeeAttendance = (emp, prd) => get(A.EMP, { emp, prd });

// Field Leave: { months, current, groups, site } / { prd, site, count, depts }
export const getFieldLeaveSetup = () => get(A.FIELD_LEAVE_SETUP);
export const getFieldLeave = (prd, group) => get(A.FIELD_LEAVE, { prd, group: group || "" });

// Attendance Regularize: () -> { sites, today }; ({groups: 1, site, to}) -> { groups };
// ({site, group, fr, to}) -> { employees: [{code, name, done}] }
export const getAttendanceRegularize = (params) => get(A.REGULARIZE, params);
// { site, group, fr, to, emps, action: "A" | "D" }
export const processAttendanceRegularize = (data) => post(A.REGULARIZE_PROCESS, data);

// New Year Leaves: () -> { years, year, sites }; ({groups: 1, site}) -> { groups };
// ({site, group, year}) -> { leaves, employees }
export const getNewYearLeaves = (params) => get(A.NEW_YEAR, params);
// { site, group, year, emps, values: { emp: { code: { newLeaves, encash } } } }
export const processNewYearLeaves = (data) => post(A.NEW_YEAR_PROCESS, data);

// Field Upload: () -> { months, current, divisions }; ({prd, divsn}) -> { prd, divsn, count, employees }
export const getFieldUpload = (params) => get(A.FIELD_UPLOAD, params);
// Bring the month from TeamSDL: { prd, divsn } -> { fetched, added, updated, skipped }
export const fetchFieldUpload = (data) => post(A.FIELD_UPLOAD_FETCH, data);
// Submit the processing job: { prd, divsn }
export const processFieldUpload = (data) => post(A.FIELD_UPLOAD_PROCESS, data);
