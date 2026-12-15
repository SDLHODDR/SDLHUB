import { formatDashDate } from "../../../shared/utils/formatUtils";

const TASK_MODAL_MAP = {
    357: {
        task_modal_typ: "Conference Room Booking",
        form_header: "Conference Room Booking Request",
        form_text: "Manage Your Conference Room Booking",
        
    },
};

/*
 * Row click -> settings for ConferenceRoomAuthorizationModal. Exported so the admin page
 * (Maintenance > Pending Authorizations) opens the same popup for any conference task.
 * row: { original: <task from getTable.php>, taskIdAuth, addedon, task }
 */
export const conferenceModalConfig = (row) => {
    const taskEmployeeConfig = {
        bookByName: row.BOOK_BY_NAME,
        room: row.original?.DETAILS?.ROOM_LABEL || "-",
        date: row.original?.DETAILS?.ASON_DATE || "-",
        taskIdAuth: row.taskIdAuth,
        reason: row.original?.DETAILS?.REMARKS || "",
            TASKID: row.original?.ID || "",
            TRAN_CODE: row.original?.TRAN_CODE || "",
            addedon:row.addedon,
            task: row.task,
            room_id: row.original?.DETAILS?.ROOM_ID || "",
            // T = pending; A = already confirmed; X / D = cancelled (task still open)
            booking_status: row.original?.DETAILS?.STATUS || "",
                    starttime: row.original?.DETAILS?.STARTTIME || row.original?.DETAILS?.START_TIME || "",
                    endtime: row.original?.DETAILS?.ENDTIME || row.original?.DETAILS?.END_TIME || "",
            book_time: row.original?.DETAILS?.BOOK_TIME || "",
            noofattd: row.original?.DETAILS?.NOOF_ATTD || "",
            room_facl1: row.original?.DETAILS?.ROOM_FACL1 || "",
            room_facl2: row.original?.DETAILS?.ROOM_FACL2 || "",
            room_facl3: row.original?.DETAILS?.ROOM_FACL3 || "",
            divsn_id: row.original?.DETAILS?.DIVSN_ID || "",
                book_by_name: row.original?.DETAILS?.BOOK_BY_NAME
                    ? `${row.original.DETAILS.BOOK_BY_EMP} - ${row.original.DETAILS.BOOK_BY_NAME}`
                    : "",
            divsn_desc: row.original?.DETAILS?.DIVSN_DESC || "",
    };

    const modalMap = TASK_MODAL_MAP[357];
    if (!modalMap) return null;

    return {
        isOpen: true,
        mode: "auth",
        mid:
            row.TRAN_CODE ??
            row.ID ??
            row.id,
        modalPage: modalMap.task_modal_typ,
        modalDate: row.addedon,
        form_header: modalMap.form_header,
        form_text: modalMap.form_text,
        showLayout: false,
        showHeader: false,
        taskIdHdn: row.taskIdAuth,
        status: row.STATUS,
        taskEmployeeConfig: taskEmployeeConfig
    };
  };

/** A task from getTable.php as the row conferenceModalConfig() expects. */
export const conferenceRowFromTask = (item) => ({
  original: item,
  taskIdAuth: item?.ID || null,
  addedon: formatDashDate(item?.CREATED_ON) || "-",
  task: `(${item?.TASK_DESC} - ${formatDashDate(item?.DETAILS?.ASON_DATE) || "-"})`,
});
