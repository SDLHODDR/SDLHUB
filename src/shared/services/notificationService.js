//import { secureRequest } from "./request";

import { hrmsRequest } from "./request";
import { HRMS_API } from "../../portals/hrms/config/hrmsApiConfig";

export const fetchNotifications = async (portal) => {
    return hrmsRequest({
        url: HRMS_API.NOTIFICATIONS.LIST,
        method: "GET",
        params: { portal },
        dedupe: true,
    });
};

// portal goes in the URL, as for the list: the API picks the database and table from it.
export const markNotificationRead = async ({ ID, portal } = {}) => {
    return hrmsRequest({
        url: HRMS_API.NOTIFICATIONS.MARK_READ,
        method: "POST",
        params: { portal },
        data: { ID },
    });
};

// All unread notifications up to maxId (the newest one in the list) become read.
export const markAllNotificationsRead = async ({ portal, maxId } = {}) => {
    return hrmsRequest({
        url: HRMS_API.NOTIFICATIONS.MARK_ALL_READ,
        method: "POST",
        params: { portal },
        data: { maxId },
    });
};

// Notification History page: the user's notifications between two dates (YYYY-MM-DD).
export const fetchNotificationHistory = async ({ portal, from, to } = {}) => {
    return hrmsRequest({
        url: HRMS_API.NOTIFICATIONS.HISTORY,
        method: "GET",
        params: { portal, from, to },
    });
};
