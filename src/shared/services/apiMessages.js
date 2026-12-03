export const API_MESSAGES = {
  /* ============================
     GENERAL
  ============================ */
  UNKNOWN: "Something went wrong. Please try again.",
  NETWORK: "Unable to connect to the server. Please check your internet connection.",
  REQUEST_CANCELLED: "Request was cancelled.",

  /* ============================
     HTTP STATUS
  ============================ */
  BAD_REQUEST: "Invalid request.",
  UNAUTHORIZED: "Your session has expired. Please login again.",
  FORBIDDEN: "You do not have permission to perform this action.",
  NOT_FOUND: "Requested resource was not found.",
  VALIDATION: "Please check the entered information.",
  SERVER_ERROR: "Internal server error. Please try again later.",

  /* ============================
     FILES
  ============================ */
  FILE_UPLOAD_FAILED: "File upload failed.",
  FILE_DOWNLOAD_FAILED: "File download failed.",

  /* ============================
     SESSION
  ============================ */
  SESSION_EXPIRED: "Your session has expired.",
  SESSION_REPLACED:
    "You were signed out because your account was signed in on another device or browser.",
};