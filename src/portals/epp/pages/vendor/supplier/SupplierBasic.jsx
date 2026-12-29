import { getSupplierOptions, saveSupplier } from "../../../services/eppSupplierService";
import VendorBasicForm from "../common/VendorBasicForm";
import TickBox from "../../../components/common/EppTickBox";

const ADDR = ["ADDR1", "ADDR2", "ADDR3", "CITY", "STATE_CODE", "PIN", "TELE1", "TELE2", "TELE3"];
const address = (prefix) => [
  [`${prefix}ADDR1`, "Address 1", "text", null, false, "col-md-4"],
  [`${prefix}ADDR2`, "Address 2", "text", null, false, "col-md-4"],
  [`${prefix}ADDR3`, "Address 3", "text", null, false, "col-md-4"],
  [`${prefix}CITY`, "City", "text"],
  [`${prefix}STATE_CODE`, "State", "select", "states"],
  [`${prefix}PIN`, "Pin Code", "text"],
  null,
  [`${prefix}TELE1`, "Telephone 1", "text"],
  [`${prefix}TELE2`, "Telephone 2", "text"],
  [`${prefix}TELE3`, "Telephone 3", "text"],
];

/** "Same as above": the corresponding address is the address (unticking clears it). */
const SameAsAbove = ({ values, setValues, disabled }) => {
  const same = Boolean(values.ADDR1) && ADDR.every((f) => (values[f] || "") === (values[`CORS_${f}`] || ""));
  return (
    <span className="form-check d-inline-flex align-items-center gap-2">
      <TickBox
        id="epp-supp-same-addr"
        className="m-0"
        checked={same}
        disabled={disabled}
        onChange={(on) =>
          setValues((prev) => ({
            ...prev,
            ...Object.fromEntries(ADDR.map((f) => [`CORS_${f}`, on ? prev[f] || "" : ""])),
          }))
        }
      />
      <label className="form-check-label" htmlFor="epp-supp-same-addr">
        Same as above
      </label>
    </span>
  );
};

// [name, label, type, optionsKey, required, col] by section, as the old page.
const SECTIONS = [
  {
    fields: [
      ["SUPP_NAME", "Supplier Name", "text", null, true],
      ["CHQ_NAME", "Cheque Name", "text"],
      ["TRADE_NAME", "Legal Name", "text"],
      ["SUPP_TYPE", "Supplier Type", "select", "suppTypes", true],
    ],
  },
  { title: "Address", icon: "ti ti-map-pin", fields: address("") },
  { title: "Corresponding Address", icon: "ti ti-map-pin-share", fields: address("CORS_"), extra: SameAsAbove },
  {
    title: "A/c Information",
    icon: "ti ti-building-bank",
    fields: [
      ["BANK_NAME", "Bank Name", "text"],
      ["AC_BRANCH_NAME", "Branch Name", "text"],
      ["AC_NO", "A/c No", "text"],
      ["AC_IFSC_NO", "IFSC Code", "text"],
      ["ACCT_CODE_AP", "A/c Payable", "select", "accounts", true],
      ["CCTR_CODE_AP", "Cost Center Payable", "select", "cctrAp", true],
      ["ACCT_CODE_AP_ADV", "A/c Advance", "select", "accounts"],
      ["CCTR_CODE_AP_ADV", "Cost Center Advance", "select", "cctrAdv"],
    ],
  },
  {
    title: "Other Details",
    icon: "ti ti-list-details",
    fields: [
      ["PAN_NO", "PAN No", "text"],
      ["GST_NO", "GST No", "text"],
      ["MSME_REGNO", "MSME Reg No", "text"],
      ["MSME_TYPE", "MSME Type", "select", "msmeTypes", true],
      ["PT_REGNO", "P.T. Reg No", "text"],
      ["ESIC_REGNO", "ESIC Reg No", "text"],
      ["TAN_NO", "Tan No.", "text"],
      ["CIN_NO", "CIN No", "text"],
      ["PRICE_LIST", "Price List", "select", "priceLists"],
      ["PRICE_LIST_CLG", "Price List Clearing", "select", "priceLists"],
      ["BLACK_LIST", "Black List", "select", "yesNo"],
      ["BLACK_LIST_DATE", "Black List Date", "date"],
      ["CONT_PERS", "Contact Person", "text"],
      ["EMAIL_ADDR", "Email Id", "email"],
      ["ITAX_RET", "Tax Return", "select", "yesNo", true],
    ],
  },
];
const CCTR = { ACCT_CODE_AP: ["CCTR_CODE_AP", "cctrAp"], ACCT_CODE_AP_ADV: ["CCTR_CODE_AP_ADV", "cctrAdv"] };

/*
 * Basic Info of a supplier (or of a new one: `supplier` null), laid out as the old page.
 * Saving doesn't send the supplier for authorization (VendorMasterPage does). onSaved(data) gets { supplier, suppliers }.
 */
const SupplierBasic = ({ supplier, setup, readOnly, onSaved, onCancel }) => (
  <VendorBasicForm
    noun="Supplier"
    record={supplier}
    setup={setup}
    readOnly={readOnly}
    sections={SECTIONS}
    cctr={CCTR}
    blackList={["BLACK_LIST", "BLACK_LIST_DATE"]}
    sizesTable="BCS_SUPPLIER"
    loadCctr={(acct) => getSupplierOptions("cctr", { acct })}
    save={(values) => saveSupplier("basic", supplier?.code || "", values)}
    onSaved={onSaved}
    onCancel={onCancel}
  />
);

export default SupplierBasic;
