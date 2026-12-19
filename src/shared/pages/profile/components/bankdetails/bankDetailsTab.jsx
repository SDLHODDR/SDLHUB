import { useState, useRef } from "react";

import { saveBankDetails } from "../../../../services/profile/profileService";

import {
  notifySuccess,
  notifyError,
  notifyWarning,
} from "../../../../services/alertService";
import ModalPortal from "../../../../components/ModalPortal";
import { focusFirstInvalid } from "../../../../utils/focusFirstInvalid";

/*
 * Supporting documents (saveBankDetails.php):
 *  - cancelled cheque: required when the bank name, branch, IFSC or account number changes
 *  - nominee's Aadhaar card: required when a new nominee is given
 */
const BANK_DOCS = {
  cheque_doc: {
    label: "Cancelled Cheque",
    hint: "Required as the bank account details are changed.",
    missing: "Please upload the cancelled cheque.",
  },
  nominee_doc: {
    label: "Nominee's Aadhaar Card",
    hint: "Required as the nominee is changed.",
    missing: "Please upload the nominee's Aadhaar card.",
  },
};
const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/jpg"];
const DOC_MAX_BYTES = 1024 * 1024;
// HR_EMP_BANK_DET.BANK_NOMINEE is VARCHAR2(20)
const NOMINEE_MAX = 20;
const NO_DOCS = { cheque_doc: null, nominee_doc: null };

// Inline error under a field (ePortal form standard)
const FieldError = ({ message }) => {
  if (!message) return null;
  return (
    <div className="text-danger mt-1" style={{ fontSize: "12px" }}>
      <i className="ti ti-alert-circle me-1"></i>
      {message}
    </div>
  );
};

/* =========================================================
   RENDER PENDING BANK DETAILS IN POPUP (Clean Card Format)
========================================================= */

const renderPendingBankDetailsHtml = (message, pendingData) => {
  if (!pendingData || Object.keys(pendingData).length === 0) {
    return `<div style="font-size: 0.95rem; color: #4b5563; line-height: 1.5;">${message}</div>`;
  }

  const fields = [
    { label: "Bank Name", value: pendingData.bank_name },
    { label: "Branch", value: pendingData.bank_branch },
    { label: "IFSC Code", value: pendingData.bank_ifsc },
    { label: "Account Number", value: pendingData.bank_acno },
    { label: "Bank Nominee", value: pendingData.bank_nominee },
  ];

  const detailRows = fields
    .filter((f) => Boolean(f.value))
    .map(
      (f) => `
      <tr style="border-bottom: 1px solid #edf2f7;">
        <td style="padding: 7px 12px; font-weight: 500; color: #64748b; width: 40%;">${f.label}</td>
        <td style="padding: 7px 12px; font-weight: 600; color: #1e293b;">${f.value}</td>
      </tr>`
    )
    .join("");

  return `
    <div style="text-align: left; font-size: 0.9rem;">
      <p style="color: #475569; margin-bottom: 14px; text-align: center; line-height: 1.5;">
        ${message}
      </p>

      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <div style="background: #f1f5f9; padding: 8px 12px; font-size: 0.78rem; font-weight: 700; text-transform: uppercase; color: #475569; letter-spacing: 0.04em; border-bottom: 1px solid #e2e8f0;">
          Pending Bank Request Details
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 0.84rem;">
          <tbody>
            ${detailRows}
          </tbody>
        </table>
      </div>
    </div>
  `;
};

const BankDetailsTab = ({ profile, onRequireReveal }) => {
  /* =========================================================
     PROFILE / EMPLOYEE
  ========================================================= */

  const emp = profile?.employee || {};

  /* =========================================================
     STATE & REFS
  ========================================================= */

  const fileInputRefs = { cheque_doc: useRef(null), nominee_doc: useRef(null) };
  const [showBankForm, setShowBankForm] = useState(false);
  const [bankSaving, setBankSaving] = useState(false);
  const [docs, setDocs] = useState(NO_DOCS);

  const [bankForm, setBankForm] = useState({
    bank_name: "",
    bank_branch: "",
    bank_ifsc: "",
    bank_acno: "",
    bank_nominee: "",
  });

  const [originalBankForm, setOriginalBankForm] = useState({
    bank_name: "",
    bank_branch: "",
    bank_ifsc: "",
    bank_acno: "",
    bank_nominee: "",
  });

  /* INLINE VALIDATION STATES */
  const [bankErrors, setBankErrors] = useState({
    bank_name: "",
    bank_branch: "",
    bank_ifsc: "",
    bank_acno: "",
    bank_nominee: "",
    cheque_doc: "",
    nominee_doc: "",
  });

  const [bankValidated, setBankValidated] = useState({
    bank_name: false,
    bank_branch: false,
    bank_ifsc: false,
    bank_acno: false,
    bank_nominee: false,
  });

  /* =========================================================
     NORMALIZATION HELPERS
  ========================================================= */

  const normalizeBankValue = (value) => {
    return String(value ?? "")
      .trim()
      .replace(/\s+/g, " ");
  };

  const normalizeBankName = (value) => {
    return normalizeBankValue(value).toUpperCase();
  };

  const normalizeBankBranch = (value) => {
    return normalizeBankValue(value).toUpperCase();
  };

  const normalizeBankIfsc = (value) => {
    return String(value ?? "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  };

  const normalizeBankAccount = (value) => {
    return String(value ?? "")
      .trim()
      .replace(/\D/g, "");
  };

  const normalizeBankNominee = (value) => {
    return normalizeBankValue(value);
  };

  /* =========================================================
     WHICH DOCUMENTS ARE NEEDED
  ========================================================= */

  // Which supporting documents the current changes need (same rule as the server).
  const requiredDocs = (formValues = bankForm) => {
    const accountChanged =
      normalizeBankName(formValues.bank_name) !== normalizeBankName(originalBankForm.bank_name) ||
      normalizeBankBranch(formValues.bank_branch) !== normalizeBankBranch(originalBankForm.bank_branch) ||
      normalizeBankIfsc(formValues.bank_ifsc) !== normalizeBankIfsc(originalBankForm.bank_ifsc) ||
      normalizeBankAccount(formValues.bank_acno) !== normalizeBankAccount(originalBankForm.bank_acno);
    const nominee = normalizeBankNominee(formValues.bank_nominee);
    const nomineeChanged = nominee !== normalizeBankNominee(originalBankForm.bank_nominee);
    return { cheque_doc: accountChanged, nominee_doc: nomineeChanged && nominee !== "" };
  };

  /* =========================================================
     DOCUMENT FILE CHANGE HANDLER
  ========================================================= */

  const handleDocumentChange = (field) => (e) => {
    const file = e.target.files?.[0];
    let error = "";
    if (file && !DOC_TYPES.includes(file.type)) {
      error = "Only PDF, JPG or PNG files are allowed.";
    } else if (file && file.size > DOC_MAX_BYTES) {
      error = "The document cannot exceed 1MB.";
    }
    if (error) e.target.value = "";

    setDocs((prev) => ({ ...prev, [field]: error ? null : file || null }));
    setBankErrors((prev) => ({ ...prev, [field]: error }));
  };

  /* =========================================================
     INLINE VALIDATION LOGIC
  ========================================================= */

  const validateBankField = (field, value) => {
    const val = String(value ?? "").trim();
    let error = "";

    switch (field) {
      case "bank_name":
        if (!val) {
          error = "Please enter Bank Name.";
        }
        break;

      case "bank_branch":
        if (!val) {
          error = "Please enter Bank Branch.";
        }
        break;

      case "bank_ifsc":
        if (!val) {
          error = "Please enter IFSC.";
        } else if (!/^[A-Z0-9]+$/.test(val)) {
          error = "Please enter a valid IFSC (letters and digits only).";
        } else if (val.length !== 11) {
          error = "IFSC must be exactly 11 characters.";
        }
        break;

      case "bank_nominee":
        if (val.length > NOMINEE_MAX) {
          error = `Bank Nominee can be at most ${NOMINEE_MAX} characters.`;
        }
        break;

      case "bank_acno":
        if (!val) {
          error = "Please enter Account Number.";
        } else if (!/^\d+$/.test(val)) {
          error = "Account Number should contain digits only.";
        } else if (val.length < 6) {
          error = "Account Number should be at least 6 digits.";
        }
        break;

      default:
        break;
    }

    return error;
  };

  const validateBankForm = (formValues = bankForm) => {
    const errors = {
      bank_name: validateBankField("bank_name", formValues.bank_name),
      bank_branch: validateBankField("bank_branch", formValues.bank_branch),
      bank_ifsc: validateBankField("bank_ifsc", formValues.bank_ifsc),
      bank_acno: validateBankField("bank_acno", formValues.bank_acno),
      bank_nominee: validateBankField("bank_nominee", formValues.bank_nominee),
      cheque_doc: "",
      nominee_doc: "",
    };

    const needed = requiredDocs(formValues);
    Object.keys(BANK_DOCS).forEach((field) => {
      if (needed[field] && !docs[field]) errors[field] = BANK_DOCS[field].missing;
      // a wrong file type / size picked earlier stays shown until another file is picked
      else if (needed[field] && bankErrors[field]) errors[field] = bankErrors[field];
    });

    setBankValidated((prev) => ({
      ...prev,
      bank_name: true,
      bank_branch: true,
      bank_ifsc: true,
      bank_acno: true,
      bank_nominee: Boolean(errors.bank_nominee),
    }));

    setBankErrors(errors);

    const valid = !Object.values(errors).some(Boolean);
    if (!valid) focusFirstInvalid();
    return valid;
  };

  /* =========================================================
     EDIT BANK
  ========================================================= */

  const handleEditBank = () => {
    // masked account number: verify the email OTP first (profile.jsx)
    if (onRequireReveal && !onRequireReveal()) return;

    const currentBank = {
      bank_name: normalizeBankName(emp?.BANK_NAME),
      bank_branch: normalizeBankBranch(emp?.AC_BRANCH_NAME),
      bank_ifsc: normalizeBankIfsc(emp?.AC_IFSC_NO),
      bank_acno: normalizeBankAccount(emp?.BANK_ACCT),
      bank_nominee: normalizeBankNominee(emp?.BANK_NOMINEE),
    };

    setBankForm(currentBank);
    setOriginalBankForm(currentBank);
    setDocs(NO_DOCS);

    setBankErrors({
      bank_name: "",
      bank_branch: "",
      bank_ifsc: "",
      bank_acno: "",
      bank_nominee: "",
      cheque_doc: "",
      nominee_doc: "",
    });

    setBankValidated({
      bank_name: false,
      bank_branch: false,
      bank_ifsc: false,
      bank_acno: false,
      bank_nominee: false,
    });

    setShowBankForm(true);
  };

  /* =========================================================
     BANK INPUT CHANGE
  ========================================================= */

  const handleBankInputChange = (field, value) => {
    let processedValue = value;

    if (field === "bank_ifsc") {
      processedValue = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11);
    } else if (field === "bank_acno") {
      processedValue = value.replace(/\D/g, "").slice(0, 30);
    }

    setBankForm((prev) => ({
      ...prev,
      [field]: processedValue,
    }));

    setBankValidated((prev) => ({
      ...prev,
      [field]: false,
    }));

    setBankErrors((prev) => ({
      ...prev,
      [field]: "",
    }));
  };

  const handleBankBlur = (field) => {
    const error = validateBankField(field, bankForm[field]);
    setBankValidated((prev) => ({ ...prev, [field]: true }));
    setBankErrors((prev) => ({ ...prev, [field]: error }));
  };

  /* =========================================================
     SAVE BANK DETAILS
  ========================================================= */

  const handleSaveBank = async () => {
    /* =======================================================
       INLINE FORM VALIDATION
    ======================================================= */

    // "No changes" first: with nothing changed no document is needed either.
    const needed = requiredDocs();
    const nomineeChanged =
      normalizeBankNominee(bankForm.bank_nominee) !== normalizeBankNominee(originalBankForm.bank_nominee);
    if (!needed.cheque_doc && !nomineeChanged) {
      notifyWarning("No changes found in bank details.");
      return;
    }

    const isValid = validateBankForm();
    if (!isValid) return;

    /* =======================================================
       NORMALIZE FORM VALUES
    ======================================================= */

    const currentBank = {
      bank_name: normalizeBankName(bankForm.bank_name),
      bank_branch: normalizeBankBranch(bankForm.bank_branch),
      bank_ifsc: normalizeBankIfsc(bankForm.bank_ifsc),
      bank_acno: normalizeBankAccount(bankForm.bank_acno),
      bank_nominee: normalizeBankNominee(bankForm.bank_nominee),
    };

    /* =======================================================
       START SUBMIT
    ======================================================= */

    setBankSaving(true);

    try {
      const formData = new FormData();
      formData.append("bank_name", currentBank.bank_name);
      formData.append("bank_branch", currentBank.bank_branch);
      formData.append("bank_ifsc", currentBank.bank_ifsc);
      formData.append("bank_acno", currentBank.bank_acno);
      formData.append("bank_nominee", currentBank.bank_nominee);

      // only the documents these changes need are sent
      Object.keys(BANK_DOCS).forEach((field) => {
        if (needed[field] && docs[field]) formData.append(field, docs[field]);
      });

      const res = await saveBankDetails(formData);

      if (res?.status) {
        setShowBankForm(false);
        setDocs(NO_DOCS);
        notifySuccess(
          res?.message ||
            "Bank details update request submitted successfully for authorization."
        );
        return;
      }

      notifyError(
        res?.message || "Unable to submit bank details update request."
      );
    } catch (error) {
      console.error("BANK UPDATE ERROR:", error);

      const responseData = error?.response?.data || error?.data;
      const apiMessage =
        responseData?.message ||
        error?.message ||
        "Unable to submit bank details update request.";

      // A field the server refused (422): shown under that field.
      const field = responseData?.data?.field;
      if (field && Object.hasOwn(bankErrors, field)) {
        setBankErrors((prev) => ({ ...prev, [field]: apiMessage }));
        if (!Object.hasOwn(BANK_DOCS, field)) {
          setBankValidated((prev) => ({ ...prev, [field]: true }));
        }
        focusFirstInvalid();
      } else if (error?.response?.status === 409 || error?.status === 409) {
        const pendingDetails = responseData?.data?.pending_data;
        notifyWarning(
          renderPendingBankDetailsHtml(apiMessage, pendingDetails)
        );
      } else {
        notifyError(apiMessage);
      }
    } finally {
      setBankSaving(false);
    }
  };

  /* =========================================================
     INLINE HELPER COMPONENTS & CLASSES
  ========================================================= */

  const getBankInputClass = (field) => {
    if (!bankValidated[field]) return "form-control";
    if (bankErrors[field]) return "form-control is-invalid";
    return "form-control is-valid";
  };

  // ✓ after a field that passed validation
  const validTick = (field) =>
    bankValidated[field] && !bankErrors[field] ? (
      <span className="text-success ms-2" style={{ fontSize: "18px", fontWeight: "bold" }}>
        ✓
      </span>
    ) : null;

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <>
      {/* =====================================================
          HEADER
      ===================================================== */}

      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h6 className="mb-1">Bank & Other Details</h6>
          <small className="text-muted">
            Bank detail changes require authorization.
          </small>
        </div>

        <button
          type="button"
          className="btn btn-primary d-inline-flex align-items-center"
          onClick={handleEditBank}
        >
          <i className="ti ti-building-bank me-2" aria-hidden="true" />
          Update
        </button>
      </div>

      {/* =====================================================
          DETAILS TABLE
      ===================================================== */}

      <div className="table-responsive">
        <table className="table table-nowrap mb-0 table-sm">
          <tbody>
            <tr>
              <td style={{ width: "220px" }}>
                <strong>Bank Name:</strong>
              </td>
              <td>{emp?.BANK_NAME || "Not Given"}</td>
            </tr>

            <tr>
              <td>
                <strong>Account Number:</strong>
              </td>
              <td>{emp?.BANK_ACCT || "Not Given"}</td>
            </tr>

            <tr>
              <td>
                <strong>IFSC:</strong>
              </td>
              <td>{emp?.AC_IFSC_NO || "Not Given"}</td>
            </tr>

            <tr>
              <td>
                <strong>Branch:</strong>
              </td>
              <td>{emp?.AC_BRANCH_NAME || "Not Given"}</td>
            </tr>

            <tr>
              <td>
                <strong>Bank Nominee:</strong>
              </td>
              <td>{emp?.BANK_NOMINEE || "Not Given"}</td>
            </tr>

            <tr>
              <td>
                <strong>Pan Number:</strong>
              </td>
              <td>{emp?.IT_NO || "Not Given"}</td>
            </tr>

            <tr>
              <td>
                <strong>Aadhaar Number:</strong>
              </td>
              <td>{emp?.AADHAR_NO || "Not Given"}</td>
            </tr>

            <tr>
              <td>
                <strong>PF (UAN):</strong>
              </td>
              <td>{emp?.UAN_NO || "Not Given"}</td>
            </tr>

            <tr>
              <td>
                <strong>ESI Number:</strong>
              </td>
              <td>{emp?.ESIC_NO || "NA"}</td>
            </tr>

            <tr>
              <td>
                <strong>Working Site:</strong>
              </td>
              <td>{emp?.WORK_SITE || "Not Given"}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* =====================================================
          BANK UPDATE MODAL
      ===================================================== */}

      {showBankForm && (
        <ModalPortal>
          <div
            className="modal fade show"
            style={{
              display: "block",
              backgroundColor: "rgba(0,0,0,0.5)",
            }}
            tabIndex="-1"
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-dialog modal-lg modal-dialog-centered">
              <div className="modal-content">
                {/* =============================================
                    MODAL HEADER
                ============================================= */}

                <div className="modal-header">
                  <div>
                    <h5 className="modal-title mb-1">Update Bank Details</h5>
                    <small className="text-muted">
                      Changes will be sent for authorization.
                    </small>
                  </div>

                  <button
                    type="button"
                    className="close"
                    aria-label="Close"
                    onClick={() => {
                      if (!bankSaving) {
                        setShowBankForm(false);
                      }
                    }}
                    disabled={bankSaving}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </div>

                {/* =============================================
                    MODAL BODY
                ============================================= */}

                <div className="modal-body">
                  <div className="alert alert-warning d-flex align-items-center mb-4">
                    <i className="ti ti-info-circle me-2"></i>
                    <span>
                      Your current bank details will remain unchanged until the
                      request is authorized.
                    </span>
                  </div>

                  <div className="row g-3">
                    {/* BANK NAME */}
                    <div className="col-md-6">
                      <label className="form-label">
                        Bank Name <span className="text-danger">*</span>
                      </label>
                      <div className="d-flex align-items-center">
                        <input
                          type="text"
                          className={getBankInputClass("bank_name")}
                          name="bank_name"
                          value={bankForm.bank_name}
                          onChange={(e) =>
                            handleBankInputChange("bank_name", e.target.value)
                          }
                          onBlur={() => handleBankBlur("bank_name")}
                          placeholder="Enter Bank Name"
                          maxLength={100}
                          autoComplete="off"
                          disabled={bankSaving}
                        />
                        {validTick("bank_name")}
                      </div>
                      <FieldError message={bankErrors.bank_name} />
                    </div>

                    {/* BRANCH */}
                    <div className="col-md-6">
                      <label className="form-label">
                        Bank Branch <span className="text-danger">*</span>
                      </label>
                      <div className="d-flex align-items-center">
                        <input
                          type="text"
                          className={getBankInputClass("bank_branch")}
                          name="bank_branch"
                          value={bankForm.bank_branch}
                          onChange={(e) =>
                            handleBankInputChange("bank_branch", e.target.value)
                          }
                          onBlur={() => handleBankBlur("bank_branch")}
                          placeholder="Enter Bank Branch"
                          maxLength={100}
                          autoComplete="off"
                          disabled={bankSaving}
                        />
                        {validTick("bank_branch")}
                      </div>
                      <FieldError message={bankErrors.bank_branch} />
                    </div>

                    {/* IFSC */}
                    <div className="col-md-6">
                      <label className="form-label">
                        IFSC <span className="text-danger">*</span>
                      </label>
                      <div className="d-flex align-items-center">
                        <input
                          type="text"
                          className={`${getBankInputClass("bank_ifsc")} text-uppercase`}
                          name="bank_ifsc"
                          value={bankForm.bank_ifsc}
                          onChange={(e) =>
                            handleBankInputChange("bank_ifsc", e.target.value)
                          }
                          onBlur={() => handleBankBlur("bank_ifsc")}
                          placeholder="Enter IFSC"
                          maxLength={11}
                          autoComplete="off"
                          disabled={bankSaving}
                        />
                        {validTick("bank_ifsc")}
                      </div>
                      <FieldError message={bankErrors.bank_ifsc} />
                    </div>

                    {/* ACCOUNT NUMBER */}
                    <div className="col-md-6">
                      <label className="form-label">
                        Account Number <span className="text-danger">*</span>
                      </label>
                      <div className="d-flex align-items-center">
                        <input
                          type="text"
                          className={`${getBankInputClass("bank_acno")} text-start`}
                          name="bank_acno"
                          value={bankForm.bank_acno}
                          onChange={(e) =>
                            handleBankInputChange("bank_acno", e.target.value)
                          }
                          onBlur={() => handleBankBlur("bank_acno")}
                          placeholder="Enter Account Number"
                          maxLength={30}
                          inputMode="numeric"
                          autoComplete="off"
                          disabled={bankSaving}
                        />
                        {validTick("bank_acno")}
                      </div>
                      <FieldError message={bankErrors.bank_acno} />
                    </div>

                    {/* NOMINEE (OPTIONAL) */}
                    <div className="col-md-12">
                      <label className="form-label">Bank Nominee</label>
                      <div className="d-flex align-items-center">
                        <input
                          type="text"
                          className={bankErrors.bank_nominee ? "form-control is-invalid" : "form-control"}
                          name="bank_nominee"
                          value={bankForm.bank_nominee}
                          onChange={(e) =>
                            handleBankInputChange("bank_nominee", e.target.value)
                          }
                          onBlur={() => handleBankBlur("bank_nominee")}
                          placeholder="Enter Bank Nominee (Optional)"
                          maxLength={NOMINEE_MAX}
                          autoComplete="off"
                          disabled={bankSaving}
                        />
                      </div>
                      <FieldError message={bankErrors.bank_nominee} />
                    </div>

                    {/* SUPPORTING DOCUMENTS: only those the changes need */}
                    {(() => {
                      const needed = requiredDocs();
                      const fields = Object.keys(BANK_DOCS).filter((field) => needed[field]);
                      if (fields.length === 0) {
                        return (
                          <div className="col-md-12">
                            <div className="small text-muted d-flex gap-2">
                              <i className="ti ti-paperclip mt-1" aria-hidden="true"></i>
                              <span>
                                Changing the bank name, branch, IFSC or account number needs a{" "}
                                <strong>cancelled cheque</strong>; a new nominee needs the{" "}
                                <strong>nominee&apos;s Aadhaar card</strong>.
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return fields.map((field) => {
                        const doc = BANK_DOCS[field];
                        const file = docs[field];
                        return (
                          <div className="col-md-6" key={field}>
                            <label className="form-label mb-1" htmlFor={`bank_${field}`}>
                              {doc.label} <span className="text-danger">*</span>
                            </label>
                            <input
                              id={`bank_${field}`}
                              ref={fileInputRefs[field]}
                              type="file"
                              name={field}
                              accept=".pdf,.jpg,.jpeg,.png"
                              onChange={handleDocumentChange(field)}
                              className={`form-control ${bankErrors[field] ? "is-invalid" : ""}`}
                              disabled={bankSaving}
                            />
                            <small className="text-muted d-block mt-1">
                              {doc.hint} PDF, JPG or PNG, max 1MB.
                            </small>
                            <FieldError message={bankErrors[field]} />
                            {file && !bankErrors[field] && (
                              <div className="small text-success mt-1 d-flex align-items-center gap-1">
                                <i className="ti ti-check"></i>
                                <span className="text-truncate">
                                  {file.name} ({(file.size / 1024).toFixed(1)} KB)
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>

                {/* =============================================
                    MODAL FOOTER
                ============================================= */}

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-primary me-2"
                    onClick={handleSaveBank}
                    disabled={bankSaving}
                  >
                    {bankSaving ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm me-2"
                          role="status"
                          aria-hidden="true"
                        ></span>
                        Submitting...
                      </>
                    ) : (
                      "Update"
                    )}
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowBankForm(false)}
                    disabled={bankSaving}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};

export default BankDetailsTab;