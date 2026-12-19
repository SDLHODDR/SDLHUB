/*
 * Parts of an "Outdoor Duty cancelled" notification (ATTN_TYPE OD_CANCEL), whose text is
 * built in gp_save.php (closeTicket): keep the wording here and there the same.
 * Returns null for any other text, which is then shown as it is.
 */
const START =
  "^Outdoor Duty cancelled: (.+?) has cancelled the Outdoor Duty request dated (\\S+) \\((.+?)\\) that was pending your authorization\\.";
const WITH_CANCEL_REMARKS = new RegExp(
  `${START} Cancellation remarks: ([\\s\\S]*?)(?: \\| Original request remarks: ([\\s\\S]*))?$`,
);
// Sent before cancellation remarks were asked for: only the request's own remarks.
const WITHOUT_CANCEL_REMARKS = new RegExp(`${START}(?: Remarks: ([\\s\\S]*))?$`);

export const parseOutdoorDutyCancel = (text) => {
  const value = String(text || "").trim();
  let match = value.match(WITH_CANCEL_REMARKS);
  if (match) {
    const [, employee, date, outType, cancelRemarks, requestRemarks = ""] = match;
    return { employee, date, outType, cancelRemarks, requestRemarks };
  }
  match = value.match(WITHOUT_CANCEL_REMARKS);
  if (!match) return null;
  const [, employee, date, outType, requestRemarks = ""] = match;
  return { employee, date, outType, cancelRemarks: "", requestRemarks };
};

/*
 * Parts of a "Leave approved" / "Leave rejected" notification (ATTN_TYPE LV_APPROVE /
 * LV_REJECT), whose text is built in lr_auth_common.php (lrNotifyDecision): keep the
 * wording here and there the same.
 */
const LEAVE_DECISION =
  /^Leave (approved|rejected): (.+?) has \1 your (.+?) leave request from (\S+) to (\S+) \((.+?)\)\.(?: It is now pending from Admin\.)?(?: (?:Remarks|Reason for rejection): ([\s\S]*))?$/;

const parseLeaveDecision = (text) => {
  const match = String(text || "").trim().match(LEAVE_DECISION);
  if (!match) return null;
  const [, decision, decidedBy, leaveType, from, to, days, remarks = ""] = match;
  return { approved: decision === "approved", decidedBy, leaveType, from, to, days, remarks };
};

/*
 * Parts of an "Outdoor Duty approved" / "Outdoor Duty rejected" notification (ATTN_TYPE
 * OD_APPROVE / OD_REJECT), whose text is built in gp_auth_common.php (gpNotifyDecision):
 * keep the wording here and there the same.
 */
const OUTDOOR_DUTY_DECISION =
  /^Outdoor Duty (approved|rejected): (.+?) has \1 your Outdoor Duty request dated (\S+) \((.+?)\)\.( Please submit your Post Meeting Remarks\.)?(?: (?:Remarks|Reason for rejection): ([\s\S]*))?$/;

const parseOutdoorDutyDecision = (text) => {
  const match = String(text || "").trim().match(OUTDOOR_DUTY_DECISION);
  if (!match) return null;
  const [, decision, decidedBy, date, outType, postRemarks, remarks = ""] = match;
  return {
    approved: decision === "approved", decidedBy, date, outType, needsPostRemarks: Boolean(postRemarks), remarks,
  };
};

/*
 * Parts of an "Outdoor Duty remarks read" notification (ATTN_TYPE OD_READ): the manager has
 * read the Post Meeting Remarks. Text built in gp_auth_common.php (gpMarkReviewRead).
 */
const OUTDOOR_DUTY_READ =
  /^Outdoor Duty remarks read: (.+?) has read your Post Meeting Remarks for the Outdoor Duty dated (\S+) \((.+?)\)\.(?: You can now close the task from the Outdoor Duty page\.)?$/;

const parseOutdoorDutyRead = (text) => {
  const match = String(text || "").trim().match(OUTDOOR_DUTY_READ);
  if (!match) return null;
  const [, decidedBy, date, outType] = match;
  return { approved: true, decidedBy, date, outType, remarks: "" };
};

/*
 * Bank details change approved / rejected by HR (ATTN_TYPE BK_APPROVE / BK_REJECT).
 * Text built in hrms/authorization/masters/authorizeBankDetails.php (bankNotifyDecision).
 */
const BANK_DECISION =
  /^Bank details (approved|rejected): (.+?) has \1 your bank details change request(?: dated (\S+))?(?: \((.+?)\))?\.(?: Your new bank details are now in your profile\.)?(?: (?:Remarks|Reason for rejection): ([\s\S]*))?$/;

const parseBankDecision = (text) => {
  const match = String(text || "").trim().match(BANK_DECISION);
  if (!match) return null;
  const [, decision, decidedBy, date = "", changed = "", remarks = ""] = match;
  return { approved: decision === "approved", decidedBy, date, changed, remarks };
};

/*
 * Family member add / update / remove approved or rejected by HR (ATTN_TYPE FM_APPROVE /
 * FM_REJECT). Text built in authorizeFamilyMember.php (familyNotifyDecision).
 */
const FAMILY_DECISION =
  /^Family member (approved|rejected): (.+?) has \1 your request to (add|update the details of|remove|change) (.+?)(?: dated (\S+))?\.(?: (?:Remarks|Reason for rejection): ([\s\S]*))?$/;
const FAMILY_ACTIONS = { add: "Add", "update the details of": "Update", remove: "Remove", change: "Change" };

const parseFamilyDecision = (text) => {
  const match = String(text || "").trim().match(FAMILY_DECISION);
  if (!match) return null;
  const [, decision, decidedBy, action, member, date = "", remarks = ""] = match;
  return { approved: decision === "approved", decidedBy, action: FAMILY_ACTIONS[action], member, date, remarks };
};

/*
 * Birthday wish liked / thanked (ATTN_TYPE BW_LIKE / BW_THANKS): the birthday person
 * reacted to the wish. Text built in birthdayWishReact.php: keep the wording the same.
 */
const BIRTHDAY_LIKE = /^Birthday wish liked: (.+?) liked your birthday wish\.(?: Your wish: ([\s\S]*))?$/;
const BIRTHDAY_THANKS = /^Birthday thanks: (.+?) replied to your birthday wish: ([\s\S]*?)(?: \| Your wish: ([\s\S]*))?$/;

const parseBirthdayLike = (text) => {
  const match = String(text || "").trim().match(BIRTHDAY_LIKE);
  if (!match) return null;
  const [, person, wish = ""] = match;
  return { approved: true, decidedBy: person, wish, remarks: "" };
};

const parseBirthdayThanks = (text) => {
  const match = String(text || "").trim().match(BIRTHDAY_THANKS);
  if (!match) return null;
  const [, person, reply, wish = ""] = match;
  return { approved: true, decidedBy: person, wish, remarks: reply };
};

/*
 * Parts of a "Ticket Booking approved / rejected" notification (ATTN_TYPE TB_APPROVE /
 * TB_REJECT), whose text is built in tb_auth_common.php (tbNotifyDecision).
 */
const TICKET_DECISION =
  /^Ticket Booking (approved|rejected): (.+?) has \1 the ticket request of (.+?) dated (\S+) \((.+?)(?:, ([^,]+?))?\)\.(?: It is now with the travel desk for booking\.)?(?: (?:Remarks|Reason for rejection): ([\s\S]*))?$/;

const parseTicketDecision = (text) => {
  const match = String(text || "").trim().match(TICKET_DECISION);
  if (!match) return null;
  const [, decision, decidedBy, person, date, route, mode = "", remarks = ""] = match;
  return { approved: decision === "approved", decidedBy, person, date, route, mode, remarks };
};

/*
 * Parts of a "Conference Room approved / rejected" notification (ATTN_TYPE CB_APPROVE /
 * CB_REJECT), whose text is built in authConferenceRooms.php (confNotifyDecision).
 */
const CONFERENCE_DECISION =
  /^Conference Room (approved|rejected): (.+?) has \1 the booking of (.+?) for (\S+), (\d\d:\d\d) to (\d\d:\d\d)(?: \((.+?)\))?\.(?: (?:Remarks|Reason for rejection): ([\s\S]*))?$/;

const parseConferenceDecision = (text) => {
  const match = String(text || "").trim().match(CONFERENCE_DECISION);
  if (!match) return null;
  const [, decision, decidedBy, person, date, from, to, room = "", remarks = ""] = match;
  return { approved: decision === "approved", decidedBy, person, date, from, to, room, remarks };
};

/* How the popup shows each decision: its parser, title, [label, value] facts and closing note. */
const LEAVE = {
  parse: parseLeaveDecision,
  title: (d) => (d.approved ? "Leave Approved by Manager" : "Leave Rejected"),
  facts: (d) => [
    ["Leave Type", d.leaveType],
    ["Dates", d.from === d.to ? d.from : `${d.from} to ${d.to}`],
    ["Duration", d.days],
  ],
  note: (d) => (d.approved ? "Pending from Admin: your leave is final once Admin confirms it." : ""),
};
const OUTDOOR_DUTY = {
  parse: parseOutdoorDutyDecision,
  title: (d) => `Outdoor Duty ${d.approved ? "Approved" : "Rejected"}`,
  facts: (d) => [["Duty Date", d.date], ["Out Type", d.outType]],
  note: (d) => (d.needsPostRemarks ? "Next step: submit your Post Meeting Remarks from the Outdoor Duty page." : ""),
};
const OUTDOOR_DUTY_READ_VIEW = {
  parse: parseOutdoorDutyRead,
  title: () => "Post Meeting Remarks Read",
  facts: (d) => [["Duty Date", d.date], ["Out Type", d.outType]],
  note: () => "Next step: close the Post Meeting Remarks task from the Outdoor Duty page.",
  byLabel: "Read By",
};
const BANK = {
  parse: parseBankDecision,
  title: (d) => `Bank Details Change ${d.approved ? "Approved" : "Rejected"}`,
  facts: (d) => [["Requested On", d.date], ["Changed", d.changed]],
  note: (d) =>
    d.approved
      ? "Your new bank details are now in your profile."
      : "Your bank details are unchanged. You can send a new request from My Profile.",
  icon: "ti-building-bank",
};
const FAMILY = {
  parse: parseFamilyDecision,
  title: (d) => `Family Member ${d.action} ${d.approved ? "Approved" : "Rejected"}`,
  facts: (d) => [["Family Member", d.member], ["Request", d.action], ["Requested On", d.date]],
  note: (d) =>
    d.approved
      ? "Your family details in My Profile are updated."
      : "Your family details are unchanged. You can send a new request from My Profile.",
  icon: "ti-users",
};
const BIRTHDAY_LIKE_VIEW = {
  parse: parseBirthdayLike,
  title: (d) => `${d.decidedBy} liked your birthday wish`,
  facts: (d) => [["Your Wish", d.wish]],
  note: () => "",
  byLabel: "Liked By",
  icon: "ti-heart-filled",
};
const BIRTHDAY_THANKS_VIEW = {
  parse: parseBirthdayThanks,
  title: (d) => `${d.decidedBy} thanked you for your wish`,
  facts: (d) => [["Your Wish", d.wish]],
  note: () => "",
  byLabel: "From",
  icon: "ti-message-heart",
  remarksLabel: "Their Reply",
};
const TICKET = {
  parse: parseTicketDecision,
  title: (d) => `Ticket Booking ${d.approved ? "Approved" : "Rejected"}`,
  facts: (d) => [["Traveller", d.person], ["Travel Date", d.date], ["Route", d.route], ["Mode", d.mode]],
  note: (d) => (d.approved ? "Next step: the travel desk will book the ticket." : ""),
};
const CONFERENCE = {
  parse: parseConferenceDecision,
  title: (d) => `Conference Room ${d.approved ? "Approved" : "Rejected"}`,
  facts: (d) => [["Booked For", d.person], ["Date", d.date], ["Time", `${d.from} to ${d.to}`], ["Room", d.room]],
  note: () => "",
};
const DECISIONS = {
  LV_APPROVE: LEAVE, LV_REJECT: LEAVE,
  OD_APPROVE: OUTDOOR_DUTY, OD_REJECT: OUTDOOR_DUTY, OD_READ: OUTDOOR_DUTY_READ_VIEW,
  TB_APPROVE: TICKET, TB_REJECT: TICKET,
  CB_APPROVE: CONFERENCE, CB_REJECT: CONFERENCE,
  BK_APPROVE: BANK, BK_REJECT: BANK,
  FM_APPROVE: FAMILY, FM_REJECT: FAMILY,
  BW_LIKE: BIRTHDAY_LIKE_VIEW, BW_THANKS: BIRTHDAY_THANKS_VIEW,
};

/* A decision on the employee's own request: it needs no action, so opening it is reading it. */
export const isRequestDecision = (type) => Object.hasOwn(DECISIONS, type ?? "");

/* { approved, title, facts, remarks, note } for the popup; null when it is not a decision or not in the known wording. */
export const describeRequestDecision = (type, text) => {
  if (!isRequestDecision(type)) return null;
  const { parse, title, facts, note, byLabel, icon, remarksLabel } = DECISIONS[type];
  const decision = parse(text);
  if (!decision) return null;
  return {
    approved: decision.approved,
    title: title(decision),
    facts: [
      ...facts(decision),
      [byLabel || (decision.approved ? "Approved By" : "Rejected By"), decision.decidedBy],
    ].filter(([, value]) => value),
    remarks: decision.remarks,
    note: note(decision),
    icon,           // optional: tabler icon of the title (default calendar check / cross)
    remarksLabel,   // optional: label of the remarks box (default Remarks / Reason for Rejection)
  };
};
