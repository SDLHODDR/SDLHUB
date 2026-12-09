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
  
      const closeTicketGP = async (id) => {
        try {
          const result = await confirmAction(
            "Close OutDoor Duty Request?"
          );
          
          if (!result) return;

          const response = await closeGPTicket({
            ID: id,
            closeTicket: true
          });

          if (response?.status) {
            notifySuccess( response?.message || "Outdoor Request Closed successfully." );
          } else {
            notifyError(response?.message || "Unable to close request.");
          }
    
          handleSuccess?.();
        } catch (err) {
          handleError(err, { context: "Close outdoor duty request", fallback: "Unable to close request." });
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