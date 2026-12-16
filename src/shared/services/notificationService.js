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
