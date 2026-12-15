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
