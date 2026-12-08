import { useCallback, useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { formatDashDate } from "../../../../shared/utils/formatUtils";
import {
  deleteSalary,
  getSalary,
  getSalaryEmployees,
  getSalarySetup,
  saveSalary,
  sendSalary,
} from "../../services/eppSalaryService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppTaskApproval from "../tasks/EppTaskApproval";
import VendorGrid from "../vendor/common/VendorGrid";
import VendorRowsTab from "../vendor/common/VendorRowsTab";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const EMPTY = { AD_CODE: "", AMOUNT: "", TYPE: "F", EFF_DATE: "", EXP_DATE: "" };
const TYPES = { F: "Fixed", P: "Percent" };
const CONFIRMED = {
  N: ["Un-Authorized", "bg-secondary"],
  T: ["In-Process", "bg-warning"],
  Y: ["Authorized", "bg-success"],
};

const money = (value) => (value === "" || value === null || value === undefined ? "0.00" : Number(value).toFixed(2));
const dash = <span className="text-muted">-</span>;
const showDate = (value) => (value ? formatDashDate(value) : dash);

const COLUMNS = [
  { header: "Ad Code", field: "AD_CODE", style: { width: "100px" } },
  { header: "Description", body: (row) => row.DESCR || dash, style: { minWidth: "180px" } },
  { header: "Type", body: (row) => TYPES[row.TYPE] || row.TYPE || dash, style: { width: "90px" } },
  { header: "Effective From", body: (row) => showDate(row.EFF_DATE), style: { width: "125px", whiteSpace: "nowrap" } },
  { header: "Effective To", body: (row) => showDate(row.EXP_DATE), style: { width: "125px", whiteSpace: "nowrap" } },
  {
    header: "Amount",
    alignHeader: "right",
    body: (row) => money(row.AMOUNT),
    style: { width: "120px", textAlign: "right" },
  },
  {
    header: "Status",
    body: (row) => {
      const [text, cls] = CONFIRMED[row.confirmed] || [row.confirmed, "bg-secondary"];
      return <Badge text={text} className={cls} />;
    },
    style: { width: "130px" },
  },
];

/* The row form, as the old page: the AD code is picked only when adding. */
const SalaryForm = ({ values, setField, errors, disabled, isNew, row, adCodes = [], types = [] }) => (
  <VendorGrid
    fields={[
      [
        "AD_CODE",
        "Ad Code",
        "select",
        isNew ? adCodes : [{ value: row.AD_CODE, label: `${row.AD_CODE} - ${row.DESCR}` }],
        true,
        "col-xl-3 col-md-6",
        { disabled: !isNew },
      ],
      ["AMOUNT", "Amount", "number", null, true, "col-xl-3 col-md-6"],
      ["TYPE", "Type", "select", types, true, "col-xl-2 col-md-4"],
      ["EFF_DATE", "Effective From", "date", null, true, "col-xl-2 col-md-4"],
      ["EXP_DATE", "Effective To", "date", null, true, "col-xl-2 col-md-4"],
    ]}
    values={values}
    setField={setField}
    errors={errors}
    disabled={disabled}
    idPrefix="epp-sal"
  />
);

const validate = (values, isNew) => {
  const errors = {};
  if (isNew && !values.AD_CODE) errors.AD_CODE = "Please select the ad code.";
  const amount = String(values.AMOUNT || "").trim();
  if (!amount) errors.AMOUNT = "Please enter the amount.";
  else if (!/^\d+(\.\d+)?$/.test(amount)) errors.AMOUNT = "Amount must be a number.";
  if (!values.TYPE) errors.TYPE = "Please select the type.";
  if (!values.EFF_DATE) errors.EFF_DATE = "Please select the effective from date.";
  if (!values.EXP_DATE) errors.EXP_DATE = "Please select the effective to date.";
  else if (values.EFF_DATE && values.EXP_DATE < values.EFF_DATE)
    errors.EXP_DATE = "Effective to can't be before effective from.";
  return errors;
};

/*
 * EPP > Admin > Payroll > Salary Structure (old employee_ad.php, BCS_EMPLOYEE_AD): pick the site
 * and employee, then add / edit the employee's allowances and deductions (each with type,
 * amount and period) and Send For Authorization. Only an AD code's latest row is listed;
 * Show history lists the older ones. Ended rows can't be changed; only un-authorized ones
 * deleted; nothing while the structure is awaiting authorization.
 *
 * Opened from the "emp_ad" task (`task`, by EppTaskOpen): the task's employee, read-only, with
 * Authorize / Reject on top.
 */
const EppSalaryStructure = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null);
  const [site, setSite] = useState("");
  const [employees, setEmployees] = useState({ site: "", list: [], loading: false });
  const [emp, setEmp] = useState(taskMode ? task.tranCode : "");
  const [loaded, setLoaded] = useState(null); // getSalary data
  const [loading, setLoading] = useState(taskMode);
  const [history, setHistory] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    getSalarySetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load salary structure page", fallback: "Unable to load the page." });
        setSetup({ canEdit: false, sites: [], adCodes: [], types: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async (code) => {
    setLoading(true);
    try {
      const res = await getSalary(code);
      if (!res?.status) throw new Error(res?.message || "Unable to load the salary structure.");
      setLoaded(res.data);
    } catch (error) {
      handleError(error, { context: "Load salary structure", fallback: "Unable to load the salary structure." });
      setLoaded(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // From a task: the task's employee (loading starts true).
  useEffect(() => {
    if (!taskMode) return undefined;
    let active = true;
    getSalary(task.tranCode)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the salary structure.");
        if (active) setLoaded(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load salary structure", fallback: "Unable to load the salary structure." });
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [taskMode, task?.tranCode]);

  const pickSite = async (next) => {
    if (!next || next === site) return;
    setSite(next);
    setEmp("");
    setLoaded(null);
    setEmployees({ site: next, list: [], loading: true });
    try {
      const res = await getSalaryEmployees(next);
      if (!res?.status) throw new Error(res?.message || "Unable to load the employees.");
      setEmployees((prev) => (prev.site === next ? { site: next, list: res.data || [], loading: false } : prev));
    } catch (error) {
      handleError(error, { context: "Load employees", fallback: "Unable to load the employees." });
      setEmployees((prev) => (prev.site === next ? { ...prev, loading: false } : prev));
    }
  };

  const pickEmployee = (next) => {
    if (!next || next === emp) return;
    setEmp(next);
    setHistory(false);
    load(next);
  };

  const close = () => {
    setEmp("");
    setLoaded(null);
  };

  const handleSend = async () => {
    if (sending || !loaded) return;
    const who = `${loaded.employee.code} - ${loaded.employee.name}`;
    const ok = await confirmAction("Send for authorization?", who, { confirmButtonClass: "dreampos-btn-primary" });
    if (!ok) return;
    setSending(true);
    try {
      const res = await sendSalary(loaded.employee.code);
      if (!res?.status) throw new Error(res?.message || "Unable to send for authorization.");
      notifySuccess(res.message || "Sent for authorization.");
      setLoaded(res.data);
    } catch (error) {
      handleError(error, { context: "Send salary structure", fallback: "Unable to send for authorization." });
    } finally {
      setSending(false);
    }
  };

  // An AD code's latest row (rows come newest first per code); history adds the older ones.
  const { shownRows, olderCount } = useMemo(() => {
    const rows = loaded?.rows || [];
    const seen = new Set();
    const latest = rows.filter((row) => (seen.has(row.AD_CODE) ? false : seen.add(row.AD_CODE)));
    return { shownRows: history ? rows : latest, olderCount: rows.length - latest.length };
  }, [loaded, history]);

  const pageTitle = entry?.screen.name || "Salary Structure";
  if (setup === null) return <SDLPageLoader />;

  const readOnly = taskMode || !setup.canEdit;
  const locked = readOnly || Boolean(loaded?.inProcess);
  const formProps = { adCodes: setup.adCodes, types: setup.types };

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
            load(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              Employee Salary Structure
              {loaded && <span className="epp-mst-count">{shownRows.length}</span>}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-vnd-picker">
                  <SDLReactSelect
                    value={site}
                    options={setup.sites}
                    onChange={pickSite}
                    placeholder={`Select site (${setup.sites.length})`}
                    isClearable={false}
                    isDisabled={setup.failed}
                  />
                </div>
                <div className="epp-vnd-picker">
                  <SDLReactSelect
                    value={emp}
                    options={employees.list}
                    onChange={pickEmployee}
                    placeholder={site ? `Select employee (${employees.list.length})` : "Select employee"}
                    isClearable={false}
                    isLoading={employees.loading}
                    isDisabled={setup.failed || !site || employees.loading}
                  />
                </div>
              </div>
            )}
          </div>

          {loading && <SDLPageLoader />}

          {/* No employee yet: the empty form (Save comes with an employee). */}
          {!loading && !loaded && !taskMode && (
            <>
              <div className="epp-vnd-note">
                <i className="ti ti-info-circle" />
                <span>Select the site and employee to see and change their salary structure.</span>
              </div>
              {!readOnly && (
                <form className="epp-vnd-inline-form" onSubmit={(event) => event.preventDefault()}>
                  <SalaryForm values={EMPTY} setField={() => {}} errors={{}} disabled isNew {...formProps} />
                  <div className="epp-vnd-form-actions">
                    <SaveButton onClick={() => {}} disabled />
                    <CancelButton onClick={() => {}} disabled />
                  </div>
                </form>
              )}
            </>
          )}

          {!loading && !loaded && taskMode && (
            <div className="text-center text-muted py-5">Unable to load this salary structure.</div>
          )}

          {!loading && loaded && (
            <>
              <div className="epp-vnd-head">
                <span className="epp-vnd-code">
                  {loaded.employee.code} - {loaded.employee.name}
                </span>
                {!loaded.employee.active && <Badge text="Inactive" className="bg-secondary" />}
                {loaded.employee.site && (
                  <span>
                    Pay Site <b>{loaded.employee.site}</b>
                  </span>
                )}
                <span>
                  Allowances <b>{money(loaded.allowances)}</b>
                </span>
                <span>
                  Deductions <b>{money(loaded.deductions)}</b>
                </span>
                {olderCount > 0 && (
                  <label className="form-check mb-0 ms-auto">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      checked={history}
                      onChange={(event) => setHistory(event.target.checked)}
                    />
                    Show history ({olderCount})
                  </label>
                )}
              </div>

              {!taskMode && loaded.inProcess && (
                <div className="epp-vnd-note">
                  <i className="ti ti-clock" />
                  <span>
                    This salary structure is awaiting authorization. It can be changed once it's authorized or rejected.
                  </span>
                </div>
              )}
              {!taskMode && !loaded.inProcess && loaded.unsent && (
                <div className="epp-vnd-note">
                  <i className="ti ti-alert-triangle" />
                  <span>Un-authorized changes aren't used until they are sent for authorization and authorized.</span>
                </div>
              )}

              <VendorRowsTab
                key={loaded.employee.code}
                inline
                rows={shownRows}
                title="Allowances and Deductions"
                noun="Ad Code"
                columns={COLUMNS}
                emptyRow={EMPTY}
                Form={SalaryForm}
                formProps={formProps}
                validate={validate}
                describe={(row) => `${row.AD_CODE} (${formatDashDate(row.EFF_DATE)})`}
                save={(row) => saveSalary(loaded.employee.code, row)}
                remove={(id) => deleteSalary(loaded.employee.code, id)}
                recordOf={(data) => data}
                onChanged={setLoaded}
                canEditRow={(row) => !row.past}
                canDeleteRow={(row) => row.confirmed === "N"}
                deleteNote="The row will be deleted permanently."
                onCancelNew={taskMode ? undefined : close}
                readOnly={locked}
              />

              {!locked && loaded.unsent && (
                <div className="epp-vnd-form-actions">
                  <SaveButton onClick={handleSend} isSubmitting={sending}>
                    Send For Authorization
                  </SaveButton>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppSalaryStructure;
