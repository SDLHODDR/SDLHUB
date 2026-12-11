import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import {
  getLoan,
  getLoanCctrs,
  getLoanScheme,
  getLoanSetup,
  openLoanDocument,
  saveLoan,
  sendLoan,
} from "../../services/eppLoanService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppTaskApproval from "../tasks/EppTaskApproval";
import VendorGrid from "../vendor/common/VendorGrid";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../components/common/EppRecordsTable";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const NEW = "__new__";
const EMPTY = {
  ISSUE_DATE: "",
  EMP_CODE: "",
  SCHEME_NO: "",
  INTEREST: "",
  ACCT_CODE_LOAN: "",
  CCTR_CODE_LOAN: "",
  BANK_CODE: "",
  PAY_MODE: "",
  LOAN_AMT: "",
  TERM: "",
  START_RECO: "",
  MON_INST: "",
  RECOVER_AMT: "",
  LOAN_NO_REF: "",
  REMARKS: "",
};
const STATUS = {
  N: ["Un-Authorized", "bg-secondary"],
  T: ["Awaiting Authorization", "bg-warning"],
  A: ["Authorized", "bg-success"],
};
const COL = "col-md-4";
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";

const num = (value) => {
  const n = Number(String(value ?? "").trim() || 0);
  return Number.isFinite(n) ? n : 0;
};
const isNumber = (value) => /^\d+(\.\d+)?$/.test(String(value ?? "").trim());

const validate = (values) => {
  const errors = {};
  const need = (name, message) => !String(values[name] ?? "").trim() && (errors[name] = message);
  need("ISSUE_DATE", "Please select the application date.");
  need("EMP_CODE", "Please select the employee.");
  need("SCHEME_NO", "Please select the scheme.");
  need("BANK_CODE", "Please select the bank.");
  need("PAY_MODE", "Please select the payment mode.");
  need("START_RECO", "Please select the recovery start date.");
  [
    ["INTEREST", "Interest percentage", true],
    ["LOAN_AMT", "Loan amount", true],
    ["TERM", "Term", true],
    ["MON_INST", "EMI", true],
    ["RECOVER_AMT", "Recover amount", false],
  ].forEach(([name, label, required]) => {
    const value = String(values[name] ?? "").trim();
    if (!value) {
      if (required) errors[name] = `Please enter the ${label.toLowerCase()}.`;
    } else if (!isNumber(value)) errors[name] = `${label} must be a number.`;
  });
  if (!errors.TERM && values.TERM && !/^\d+$/.test(String(values.TERM).trim()))
    errors.TERM = "Term must be a whole number of months.";
  ["LOAN_AMT", "TERM", "MON_INST"].forEach((name) => {
    if (!errors[name] && values[name] && num(values[name]) <= 0) errors[name] = "Must be more than 0.";
  });
  if (!errors.START_RECO && values.ISSUE_DATE && values.START_RECO < values.ISSUE_DATE)
    errors.START_RECO = "Recovery can't start before the application date.";
  if (!errors.RECOVER_AMT && !errors.LOAN_AMT && num(values.RECOVER_AMT) > num(values.LOAN_AMT))
    errors.RECOVER_AMT = "Recover amount can't be more than the loan amount.";
  return errors;
};

/*
 * EPP > Admin > Payroll > Loans (old loans.php, BCS_LOANS): loans of the login site's employees.
 * Opens on an empty new-loan form (Save adds it; the picker opens an existing one, Cancel goes
 * back to the empty form). Picking a scheme fills its interest, loan account and cost center.
 * A saved, un-authorized loan can be changed and sent for authorization; authorizing it makes
 * the advance payment voucher. Loans awaiting authorization or authorized are read-only.
 * The navy toggle beside the picker lists every loan (Update / View opens it); the list also shows
 * below an open loan.
 *
 * Opened from the "loans" task (`task`, by EppTaskOpen): the task's loan, read-only, with
 * Authorize / Reject on top.
 */
const EppLoans = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState(taskMode ? task.tranCode : "");
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(taskMode);
  const [values, setValues] = useState(EMPTY);
  const [cctrs, setCctrs] = useState([]);
  const [cctrLoading, setCctrLoading] = useState(false);
  const [document, setDocument] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [view, setView] = useState("form"); // form | table
  const fileRef = useRef(null);

  useEffect(() => {
    let active = true;
    getLoanSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the loans page.");
        if (!active) return;
        setSetup(res.data);
        if (!taskMode && res.data?.canEdit) setSelected((prev) => prev || NEW);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load loans page", fallback: "Unable to load the loans page." });
        setSetup({ canEdit: false, loans: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, [taskMode]);

  const clearFile = () => {
    setDocument(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  // Shows a loan (or the empty form for NEW / none).
  const show = (loan) => {
    setRecord(loan);
    setValues(loan ? { ...EMPTY, ...loan.values } : EMPTY);
    setCctrs(loan?.cctrs || []);
    setErrors({});
    clearFile();
  };

  const request = useRef(0); // the latest loan request (older answers are ignored)
  const fetchLoan = (code) => {
    const mine = ++request.current;
    return getLoan(code)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the loan.");
        if (mine === request.current) show(res.data);
      })
      .catch((error) => {
        if (mine !== request.current || error?.cancelled) return;
        handleError(error, { context: "Load loan", fallback: "Unable to load the loan." });
        show(null);
      })
      .finally(() => mine === request.current && setLoading(false));
  };

  // Opens a loan, or the empty form (NEW).
  const open = (code) => {
    setSelected(code);
    if (!code || code === NEW) {
      request.current += 1;
      setLoading(false);
      show(null);
      return;
    }
    setLoading(true);
    fetchLoan(code);
  };

  // From a task: the task's loan.
  useEffect(() => {
    if (taskMode) fetchLoan(task.tranCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const loadCctrs = async (acct) => {
    setCctrs([]);
    if (!acct) return;
    setCctrLoading(true);
    try {
      const res = await getLoanCctrs(acct);
      if (res?.status) setCctrs(res.data || []);
    } catch (error) {
      handleError(error, { context: "Load cost centers", fallback: "Unable to load the cost centers." });
    } finally {
      setCctrLoading(false);
    }
  };

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (name === "ACCT_CODE_LOAN") {
      setValues((prev) => ({ ...prev, CCTR_CODE_LOAN: "" }));
      loadCctrs(value);
    }
    // The scheme's interest, loan account and cost center (as the old page).
    if (name === "SCHEME_NO" && value) {
      getLoanScheme(value)
        .then((res) => {
          if (!res?.status) return;
          const { interest, acct, cctr, cctrs: list } = res.data;
          setValues((prev) =>
            prev.SCHEME_NO === value
              ? { ...prev, INTEREST: interest || "", ACCT_CODE_LOAN: acct || "", CCTR_CODE_LOAN: cctr || "" }
              : prev,
          );
          setCctrs(list || []);
          setErrors((prev) => ({ ...prev, INTEREST: "", ACCT_CODE_LOAN: "", CCTR_CODE_LOAN: "" }));
        })
        .catch((error) => handleError(error, { context: "Load scheme", fallback: "Unable to load the scheme." }));
    }
  };

  const applySaved = (data) => {
    setSetup((prev) => ({ ...prev, loans: data.loans || prev.loans }));
    setSelected(data.loan.code);
    show(data.loan);
  };

  const handleSave = async () => {
    if (saving) return;
    const next = validate(values);
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveLoan(record?.code || "", values, document);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save the loan."), { data: res });
      notifySuccess(res.message || "Saved.");
      applySaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save loan", fallback: "Unable to save the loan." });
    } finally {
      setSaving(false);
    }
  };

  const handleSend = async () => {
    if (sending || !record) return;
    const ok = await confirmAction("Send for authorization?", `Loan ${record.code} - ${record.empName}`, {
      confirmButtonClass: "dreampos-btn-primary",
    });
    if (!ok) return;
    setSending(true);
    try {
      const res = await sendLoan(record.code);
      if (!res?.status) throw new Error(res?.message || "Unable to send for authorization.");
      notifySuccess(res.message || "Sent for authorization.");
      applySaved(res.data);
    } catch (error) {
      handleError(error, { context: "Send loan", fallback: "Unable to send for authorization." });
    } finally {
      setSending(false);
    }
  };

  const openDoc = () =>
    openLoanDocument(record.code).catch((error) =>
      handleError(error, { context: "Open loan document", fallback: "Unable to open the document." }),
    );

  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (saving || sending) return;
    if (view === "table") open(NEW);
    setView(view === "table" ? "form" : "table");
  };
  const openFromTable = (code) => {
    open(code);
    setView("form");
  };

  const pageTitle = entry?.screen.name || "Loans";
  if (setup === null) return <SDLPageLoader />;

  const options = setup.options || {};
  const readOnly = taskMode || !setup.canEdit;
  const locked = readOnly || (record && record.status !== "N");
  const disabled = locked || saving || sending || setup.failed;
  const isNew = selected === NEW;
  const status = STATUS[record?.status] || [record?.status || "-", "bg-secondary"];
  const loanOptions = (setup.loans || []).map((l) => ({ value: l.code, label: l.label }));
  const balance = (num(values.LOAN_AMT) - num(values.RECOVER_AMT)).toFixed(2);
  const sizes = setup.sizes || {};
  const loans = setup.loans || [];
  const amount = (field, header) => ({
    field,
    header,
    sortable: true,
    alignHeader: "right",
    className: "text-end",
    body: (l) => (l[field] === "" ? "" : num(l[field]).toFixed(2)),
  });
  const loansTable = (
    <EppRecordsTable
      rows={loans}
      columns={[
        { field: "code", header: "Loan No", sortable: true, className: "fw-semibold", style: { width: "100px" } },
        {
          field: "empName",
          header: "Employee",
          sortable: true,
          body: (l) => (
            <>
              {l.empName}
              <div className="text-muted small">{l.empCode}</div>
            </>
          ),
        },
        { field: "scheme", header: "Scheme", sortable: true, style: { width: "90px" } },
        { field: "issueDate", header: "Application Date", style: { width: "120px", whiteSpace: "nowrap" } },
        amount("loanAmt", "Loan Amount"),
        amount("emi", "EMI"),
        amount("balance", "Balance"),
        {
          field: "status",
          header: "Status",
          sortable: true,
          style: { width: "120px" },
          body: (l) => {
            const [text, cls] = STATUS[l.status] || [l.status || "-", "bg-secondary"];
            return <Badge text={text} className={cls} />;
          },
        },
      ]}
      openCode={view === "form" && !isNew ? selected : null}
      onOpen={openFromTable}
      disabled={saving || sending}
      view={(l) => readOnly || l.status !== "N"}
    />
  );

  const grid = (fields) => (
    <VendorGrid
      fields={fields}
      values={{ ...values, BALANCE_AMT: record && locked ? record.values.BALANCE_AMT : balance }}
      setField={setField}
      errors={errors}
      disabled={disabled}
      sizes={sizes}
      idPrefix="epp-loan"
    />
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{taskMode ? `Authorize ${pageTitle}` : pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || pageTitle }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Admin" },
                  { text: entry?.menu.name || "Payroll" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            fetchLoan(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table" ? (
                `All Loans (${loans.length})`
              ) : (
                <>
                  {isNew ? "New Loan" : record || taskMode ? "Loan Details" : "Loans"}
                  {!isNew && !record && !taskMode && <span className="epp-mst-count">{loanOptions.length}</span>}
                </>
              )}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-vnd-picker">
                  <SDLReactSelect
                    value={isNew ? "" : selected}
                    options={loanOptions}
                    onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                    placeholder={`Select loan (${loanOptions.length})`}
                    isClearable={false}
                    isDisabled={setup.failed}
                  />
                </div>
                <EppViewToggle view={view} onToggle={toggleView} disabled={setup.failed || saving || sending} />
              </div>
            )}
          </div>

          {view === "table" && !taskMode && !setup.failed && loansTable}

          {view === "form" && loading && <SDLPageLoader />}

          {view === "form" && !loading && !selected && (
            <div className="text-center text-muted py-5">Select a loan to view it.</div>
          )}

          {view === "form" && !loading && selected && !isNew && !record && (
            <div className="text-center text-muted py-5">Unable to load this loan.</div>
          )}

          {view === "form" && !loading && (isNew || record) && (
            <>
              {record && (
                <div className="epp-vnd-head">
                  <span className="epp-vnd-code">
                    {record.code} - {record.empName}
                  </span>
                  <Badge text={status[0]} className={status[1]} />
                  {record.changedOn && (
                    <span>
                      <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                      {record.changedBy && (
                        <>
                          {" "}
                          by <b>{record.changedBy}</b>
                        </>
                      )}
                    </span>
                  )}
                </div>
              )}

              {!taskMode && record?.status === "T" && (
                <div className="epp-vnd-note">
                  <i className="ti ti-clock" />
                  <span>This loan is awaiting authorization and can't be changed.</span>
                </div>
              )}
              {!taskMode && record?.status === "A" && (
                <div className="epp-vnd-note">
                  <i className="ti ti-lock" />
                  <span>This loan is authorized (its payment voucher is made) and can't be changed.</span>
                </div>
              )}
              {!taskMode && record?.status === "N" && !readOnly && (
                <div className="epp-vnd-note">
                  <i className="ti ti-alert-triangle" />
                  <span>This loan isn't authorized yet. Send it for authorization when it's ready.</span>
                </div>
              )}

              <form
                noValidate
                className="epp-vnd-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSave();
                }}
              >
                {grid([
                  ["ISSUE_DATE", "Application Date", "date", null, true, COL],
                  ["EMP_CODE", "Employee", "select", options.employees, true, COL],
                  ["SCHEME_NO", "Scheme No", "select", options.schemes, true, COL],
                  ["INTEREST", "Interest Percentage", "number", null, true, COL],
                  ["ACCT_CODE_LOAN", "Loan Account", "select", options.accounts, false, COL],
                  [
                    "CCTR_CODE_LOAN",
                    "Cost Center",
                    "select",
                    cctrs,
                    false,
                    COL,
                    { loading: cctrLoading, disabled: !values.ACCT_CODE_LOAN },
                  ],
                  ["BANK_CODE", "Bank Code", "select", options.banks, true, COL],
                  ["PAY_MODE", "Payment Mode", "select", options.payModes, true, COL],
                  ["LOAN_AMT", "Loan Amount", "number", null, true, COL],
                  ["TERM", "Term (In Months)", "number", null, true, COL],
                  ["START_RECO", "Recovery Start Date", "date", null, true, COL],
                  ["MON_INST", "EMI", "number", null, true, COL],
                  ["RECOVER_AMT", "Recover Amount", "number", null, false, COL],
                  ["BALANCE_AMT", "Balance", "number", null, false, COL, { disabled: true }],
                  ["LOAN_NO_REF", "Reference Voucher No", "text", null, false, COL],
                ])}
                <div className="row g-3 mt-0">
                  <div className="col-md-8">{grid([["REMARKS", "Remarks", "text", null, false, "col-12"]])}</div>
                  <div className="col-md-4">
                    <label className="form-label" htmlFor="epp-loan-document">
                      Document Upload
                    </label>
                    <input
                      id="epp-loan-document"
                      ref={fileRef}
                      type="file"
                      accept={DOC_ACCEPT}
                      className={`form-control${errors.document ? " is-invalid" : ""}`}
                      onChange={(event) => {
                        setDocument(event.target.files?.[0] || null);
                        setErrors((prev) => ({ ...prev, document: "" }));
                      }}
                      disabled={disabled}
                    />
                    {errors.document && <div className="invalid-feedback d-block">{errors.document}</div>}
                    {record?.document && (
                      <button type="button" className="btn btn-link btn-sm p-0 mt-1" onClick={openDoc}>
                        <i className="ti ti-file-download me-1" />
                        View current document
                      </button>
                    )}
                    {!record?.document && <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB.</div>}
                  </div>
                </div>

                {!readOnly && (
                  <div className="epp-vnd-form-actions">
                    {!locked && (
                      <SaveButton
                        type="submit"
                        onClick={undefined}
                        isSubmitting={saving}
                        isEditing={Boolean(record)}
                        disabled={sending || setup.failed}
                      />
                    )}
                    <CancelButton onClick={() => open(NEW)} disabled={saving || sending} />
                    {record?.status === "N" && (
                      <SaveButton onClick={handleSend} isSubmitting={sending} disabled={saving}>
                        Send For Authorization
                      </SaveButton>
                    )}
                  </div>
                )}
              </form>

              {!taskMode && record && (
                <>
                  <EppRecordsTitle>All Loans ({loans.length})</EppRecordsTitle>
                  {loansTable}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppLoans;
