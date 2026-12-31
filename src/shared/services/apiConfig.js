export const PORTALAPI = {
  AUTH: {
    LOGIN: "/auth.php",
    CAPTCHA: "/captcha.php",
    LOGOUT: "/logout.php",
    SESSION_CHECK: "/session_check.php",
    SESSION_KEEPALIVE: "/session_keepalive.php",
    FORGOT_PASSWORD: "/forgot_password.php",
    RESET_PASSWORD: "/reset_password.php",
    VERIFY_OTP: "/verify_otp.php",
    CHANGE_PASSWORD: "/change_password.php", // logged in: current password + new one
    REMOTE_LOGIN: "/remoteLogin.php", // the SFM mobile app's Leave link (RemoteLogin.jsx)
  },

  CALENDAR: {
    GET: "/getCalendar.php",
  },

  AUTHORIZATION: {
    TASKDATA: "/getAuthorization.php",
    TASKTABLEDATA: "/getTable.php"
  },

  NOTIFICATIONS: {
    LIST: "/notifications/getNotifications.php",
    MARK_READ: "/notifications/markNotificationRead.php",
    MARK_ALL_READ: "/notifications/markAllNotificationsRead.php",
    HISTORY: "/notifications/getNotificationHistory.php", // Notification History page (older notifications)
  },

  TELEGRAM: {
    COUNTS: "/telegram/counts",
    GROUPS: {
      LIST: "/telegram/groups/list",
      CREATE: "/telegram/groups/create",
      SAVE_BROADCAST_MESSAGE: "/telegram/groups/save-broadcast-message",
      DIVISIONS: "/telegram/groups/divisions",
      COMPANIES: "/telegram/groups/companies",
      DEPARTMENTS: "/telegram/groups/departments",
      HQ: "/telegram/groups/hq",
      HRMS_MEMBERS: "/telegram/groups/list-hrms-members",
    },
    MEMBERS: {
      LIST: "/telegram/members/list",
      LIST_REGION: "/telegram/members/list-region",
      CREATE: "/telegram/members/save-list",
      ASSIGN_GROUPS: "/telegram/members/savemembers-group",
      MEMBER_GROUPS: "/telegram/members/listmember-group",
      GROUP_MEMBERS: "/telegram/members/group-members",
      SAVE_DM: "/telegram/members/save-member-dm",
    },
    INVITATIONS: {
      GENERATE: "/telegram/invitations/generate",
      MINE: "/telegram/invitations/mine",
    },
  },

  PROFILE: {
    GET_PROFILE_DATA: "/common/profile/getProfileData.php", // Get profile Data
    UPLOAD_PROFILE_IMAGE: "/common/profile/uploadProfileImage.php", // Upload profile Data
    SAVE_FAMILY_MEMBER: "/common/profile/saveFamilyMember.php", //Save family Data
    DELETE_FAMILY_MEMBER: "/common/profile/deleteFamilyMember.php", //Delete family Data
    SAVE_BANK_DETAILS: '/common/profile/saveBankDetails.php', //Save bank details
    SAVE_PERSONAL_DETAILS: "/common/profile/savePersonalDetails.php",
    PROFILE_REVEAL_OTP: "/common/profile/profileRevealOtp.php", // Email OTP to show masked details
  },

  POLICY_ENDORSEMENT: {
    GET_PENDING_POLICIES: "/policyEndorsement/getPendingPolicies.php", // Get Pending Policies
    ACCEPT_POLICY: "/policyEndorsement/acceptPolicy.php" // Accept Policies
  }

};