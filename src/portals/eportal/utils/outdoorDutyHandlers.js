import {
  sendauthGPDataDetails,
  resendauthGPDataDetails,
  closeGPTicket,
  closePostRemarksTask,
} from "../services/outdoorDutyService";

import { notifySuccess, confirmAction, notifyError } from "../../../shared/services/alertService";
import { handleError } from "../../../shared/services/errorHandler";

export const createOutdoorDutyHandlers = ({ handleSuccess, openModal, openView }) => {
  const sendAuth = async (id) => {
    const result = await confirmAction(
      "Send for Authorization?"
    );

        if (!result) return;
    
          const response = await sendauthGPDataDetails({
            ID: id,
            sendAuth: true
          });
  
          if (response?.status) {
            notifySuccess( response?.message || "Authorization request sent successfully.");
            handleSuccess?.();
          } else {
            notifyError(response?.message || "Unable to send authorization request.");
          }
    };
  
    const resendAuth = async (id) => {
      const result = await confirmAction(
        "Resend Authorization?"
      );
       
        if (!result) return;
          const response = await resendauthGPDataDetails({
            ID: id,
            resendAuth: true
          });
          
          if (response?.status) {
            notifySuccess( response?.message || "Authorization request resent successfully." );
            handleSuccess?.();
          } else {
            notifyError(response?.message || "Unable to resend authorization request.");
          }
      };
  
      const updateRemarks = (rowData) => {
        openModal({
          mode: "postremark",
          id: rowData.id,
          data: rowData,
          isPostRemark:true
        });
      };
  
      // Self cancel (only before approval). A request pending authorization is withdrawn
      // from the manager, who gets a cancellation notice.
      const closeTicketGP = async (row) => {
        const pending = row?.status?.trim()?.toUpperCase() === "T";
        try {
          const result = await confirmAction(
            pending
              ? "Cancel this Outdoor Duty request? It will be withdrawn from your manager, who will be notified."
              : "Cancel this Outdoor Duty request?"
          );

          if (!result) return;

          const response = await closeGPTicket({
            ID: row.id,
            closeTicket: true
          });

          if (response?.status) {
            notifySuccess(response?.message || "Outdoor Duty request cancelled successfully.");
          } else {
            notifyError(response?.message || "Unable to cancel the request.");
          }
    
          handleSuccess?.();
        } catch (err) {
          handleError(err, { context: "Cancel outdoor duty request", fallback: "Unable to cancel the request." });
        }
      };
  
      // Close the post meeting remarks task once the approver has read the remarks
      const closePostTask = async (id) => {
        const result = await confirmAction("Your manager has read the Post Meeting Remarks. Close this task?");
        if (!result) return;
        try {
          const response = await closePostRemarksTask(id);
          if (response?.status) {
            notifySuccess(response?.message || "Task closed successfully.");
          } else {
            notifyError(response?.message || "Unable to close the task.");
          }
          handleSuccess?.();
        } catch (err) {
          handleError(err, { context: "Close post remarks task", fallback: "Unable to close the task." });
          handleSuccess?.();
        }
      };

      // Read-only details, shown once post meeting remarks exist (old ePortal "View")
      const viewGP = (rowData) => openView?.(rowData.id);
      const editGP = null;
      const deleteGP = null;

  return { sendAuth, resendAuth, updateRemarks, closeTicketGP, closePostTask, viewGP, editGP, deleteGP };
};