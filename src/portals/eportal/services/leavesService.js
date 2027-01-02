import { eportalRequest } from "../../../shared/services/request"; // central handler
import { EPORTAL_API } from "../config/eportalApiConfig";

// month: "YYYY-MM", the month shown in the page's calendar; year: "YYYY", that whole year
// (neither: the current year).
export const leaveRequestFetchData = ({ month, year } = {}) =>
  eportalRequest({
    url: EPORTAL_API.LEAVEREQUEST.GET_LR_LIST,
    method: "GET",
    params: year ? { year } : month ? { month } : undefined,
    dedupe: true,
    fallback: {
      status: false,
      data: [],
    },
  });

export const getLRDataDetails = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.LEAVEREQUEST.LRData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const saveLRData = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.LEAVEREQUEST.SAVELRData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const editLRData = () => {};

export const authLRData = async (payload = {}) =>
  eportalRequest({
    url:  EPORTAL_API.LEAVEREQUEST.AUTHLRData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const rejectLRData = async (payload = {}) =>
  eportalRequest({
    url:  EPORTAL_API.LEAVEREQUEST.REJECTLEAVEData,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const getTBRList = async (payload = {}) =>
  eportalRequest({
    url:  EPORTAL_API.LEAVEREQUEST.LR_LIST,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const checkCL = (payload = {}) =>
  eportalRequest({
    url:  EPORTAL_API.LEAVEREQUEST.CHECKCLDATA,
    method: "POST",
    dedupe: true,
    data: payload,
  });

export const checkOL = async (payload = {}) =>
  eportalRequest({
    url:  EPORTAL_API.LEAVEREQUEST.CHECKOLDATA,
    method: "POST",
    dedupe: true,
    data: payload,
  });

// Checks for pending leave requests: { ids } for the list, { ids: [id], detail: true,
// history_days } for the popup (balances, recent leave, teammates on leave).
export const getLeaveAuthInsights = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.LEAVEREQUEST.AUTH_INSIGHTS,
    method: "POST",
    data: payload,
  });

// Approve ("A") or reject ("R") several requests: { action, ids, remarks }.
export const bulkLeaveAuth = (payload = {}) =>
  eportalRequest({
    url: EPORTAL_API.LEAVEREQUEST.AUTH_BULK,
    method: "POST",
    data: payload,
  });
