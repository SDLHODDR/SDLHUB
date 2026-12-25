/* Helpers shared by the Payment Voucher and Direct Payment pages. */

export const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", Y: "bg-success", X: "bg-dark" };
export const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;

/** The party's bank details on the header form (filled in when a party is picked; may be changed). */
export const partyBankFields = (acNoMax) => ({
  fields: [
    ["sundryBank", "Sundry Bank Name", "plain", null, false, "col-lg-3 col-md-6"],
    ["sundryBranch", "Branch Name", "plain", null, false, "col-lg-3 col-md-6"],
    ["sundryIfsc", "IFSC Code", "text", null, false, "col-lg-3 col-md-6"],
    ["sundryAcno", "A/c No", "text", null, false, "col-lg-3 col-md-6"],
  ],
  sizes: { sundryBank: 100, sundryBranch: 100, sundryIfsc: 15, sundryAcno: acNoMax },
});

/** What picking a party fills in (old getTypeSundryCodeBank / getSundryChequeName). */
export const fillFromParty = (setField, info) => {
  setField("sundryBank", info?.bank || "");
  setField("sundryBranch", info?.branch || "");
  setField("sundryIfsc", info?.ifsc || "");
  setField("sundryAcno", info?.acNo || "");
  setField("chqName", info?.chqName || "");
};
