import { show } from "../vendor/common/vendorHelpers";

// [title, icon, [[field, label, wide?]]] as the old page's cards.
const CARDS = [
  [
    "Basic Information",
    "ti ti-user",
    [
      ["BIRTH_DATE", "Birth Date"],
      ["GENDER", "Gender"],
      ["NATIONALITY", "Nationality"],
      ["RELIGION", "Religion"],
      ["BLOOD_GRP", "Blood Group"],
      ["M_STATUS", "Marital Status"],
      ["CITIZEN", "Citizen"],
      ["EMP_TYPE", "Type"],
      ["MOBILE_NO", "Mobile No"],
      ["TEL_NO_EMERG", "Emrg. Mobile No"],
      ["AADHAR_NO", "Adhar Card No"],
      ["IT_NO", "PAN No"],
      ["EMAIL_ID_OFF", "Office Email"],
      ["EMAIL_ID_PER", "Permanent Mail"],
    ],
  ],
  [
    "Bank Details",
    "ti ti-building-bank",
    [
      ["BANK_CODE", "Bank Code"],
      ["BANK_NAME", "Bank Name"],
      ["AC_BRANCH_NAME", "Branch Name"],
      ["AC_IFSC_NO", "IFSC Code"],
      ["BANK_ACCT", "Bank A/c No"],
      ["BANK_NOMINEE", "Bank Nominee"],
    ],
  ],
  [
    "Current Address",
    "ti ti-address-book",
    [
      ["CUR_ADDRESS", "Address", true],
      ["CUR_CITY", "City"],
      ["CUR_STATE", "State"],
      ["CUR_PIN", "Pincode"],
      ["CUR_TEL", "Telephone"],
    ],
  ],
  [
    "Permanent Address",
    "ti ti-address-book",
    [
      ["PER_ADDRESS", "Address", true],
      ["PER_CITY", "City"],
      ["PER_STATE", "State"],
      ["PER_PIN", "Pincode"],
      ["PER_TEL", "Telephone"],
    ],
  ],
  [
    "Office Details",
    "ti ti-briefcase",
    [
      ["DIVISION", "Division"],
      ["DEPARTMENT", "Department"],
      ["DESIGNATION", "Designation"],
      ["GRADE", "Grade"],
      ["DOMICILE", "Domicile"],
      ["FPF_NO", "F.P.F. No"],
      ["PF_NO", "P.F. No"],
      ["PF_NOMINEE", "P.F. Nominee"],
      ["APPRAISER", "Appraiser"],
      ["STATION", "Station Code"],
      ["ESIC_NO", "ESIC No"],
      ["UAN_NO", "UAN No"],
      ["MEMBER_ID", "Member ID"],
      ["REPORT_TO", "Reporting To"],
      ["MAIDEN_NAME", "Maiden Name"],
      ["ORGANOGRAM", "Organogram"],
      ["PROBATION", "Probation"],
      ["PROBATION_PRD", "Probation Period"],
      ["DATE_CONF", "Confirmation Date"],
      ["JOINED_AS", "Joined As"],
      ["DATE_JOIN", "Join Date"],
      ["EMP_JD_ID", "Job Description"],
      ["RELIEVE_DATE", "Relieving Date"],
      ["GRATUITY_DATE", "Gratuity Date"],
      ["RETIRE_AGE", "Retirement Age"],
    ],
  ],
];

/* Basic Info of an employee: HR's details, read-only, in the old page's cards. */
const EmployeeInfo = ({ info }) => (
  <div className="row g-3">
    {CARDS.map(([title, icon, fields]) => (
      <div className="col-lg-6" key={title}>
        <div className="epp-emp-card">
          <div className="epp-emp-card-head">
            <i className={icon} />
            {title}
          </div>
          <div className="epp-emp-card-body">
            {fields.map(([field, label, wide]) => (
              <div className={`epp-emp-item${wide ? " is-wide" : ""}`} key={field}>
                <span className="epp-emp-label">{label}</span>
                <span className="epp-emp-value">{show(info[field])}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    ))}
  </div>
);

export default EmployeeInfo;
