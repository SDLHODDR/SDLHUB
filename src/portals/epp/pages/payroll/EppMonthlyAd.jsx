import { useCallback, useEffect, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import {
  deleteMonthlyAd,
  getMonthlyAd,
  getMonthlyAdEmployees,
  getMonthlyAdSetup,
  saveMonthlyAd,
  sendMonthlyAd,
} from "../../services/eppMonthlyAdService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppTaskApproval from "../tasks/EppTaskApproval";
import VendorGrid from "../vendor/common/VendorGrid";
import VendorRowsTab from "../vendor/common/VendorRowsTab";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const EMPTY = { AD_CODE: "", MONTH_CODE: "", TYPE: "F", AMOUNT: "" };
const TYPES = { F: "Fixed", P: "Percent", N: "Not Applicable" };
const STATUS = {
  N: ["Un-Authorized", "bg-secondary"],
  T: ["In-Process", "bg-warning"],
  Y: ["Authorized", "bg-success"],
};

const money = (value) => (value === "" || value === null || value === undefined ? "0.00" : Number(value).toFixed(2));
const dash = <span className="text-muted">-</span>;

const COLUMNS = [
  { header: "Period Code", field: "MONTH_CODE", style: { width: "120px" } },
  { header: "Ad Code", field: "AD_CODE", style: { width: "100px" } },
  { header: "Description", body: (row) => row.DESCR || dash, style: { minWidth: "180px" } },
  { header: "Type", body: (row) => TYPES[row.TYPE] || row.TYPE || dash, style: { width: "130px" } },
  {
    header: "Amount",
    alignHeader: "right",
    body: (row) => money(row.AMOUNT),
    style: { width: "120px", textAlign: "right" },
  },
  {
    header: "Status",
    body: (row) => {
      const [text, cls] = STATUS[row.status] || [row.status, "bg-secondary"];
      return <Badge text={text} className={cls} />;
    },
    style: { width: "130px" },
  },
];

/* The row form, as the old page (an edited row's period stays pickable even from another year). */
const MonthlyForm = ({ values, setField, errors, disabled, isNew, row, adCodes = [], periods = [], types = [] }) => (
  <VendorGrid
    fields={[
      ["AD_CODE", "Ad Code", "select", adCodes, true, "col-xl-3 col-md-6"],
      [
        "MONTH_CODE",
        "Period Code",
        "select",
        !isNew && row && !periods.some((p) => p.value === row.MONTH_CODE)
          ? [{ value: row.MONTH_CODE, label: row.MONTH_CODE }, ...periods]
          : periods,
        true,
        "col-xl-3 col-md-6",
      ],
      ["TYPE", "Type", "select", types, true, "col-xl-3 col-md-6"],
      ["AMOUNT", "Amount", "number", null, true, "col-xl-3 col-md-6"],
    ]}
    values={values}
    setField={setField}
    errors={errors}
    disabled={disabled}
    idPrefix="epp-moa"
  />
);

const validate = (values) => {
  const errors = {};
  if (!values.AD_CODE) errors.AD_CODE = "Please select the ad code.";
  if (!values.MONTH_CODE) errors.MONTH_CODE = "Please select the period code.";
  if (!values.TYPE) errors.TYPE = "Please select the type.";
  const amount = String(values.AMOUNT || "").trim();
  if (!amount) errors.AMOUNT = "Please enter the amount.";
  else if (!/^\d+(\.\d+)?$/.test(amount)) errors.AMOUNT = "Amount must be a number.";
  return errors;
};

/*
 * EPP > Admin > Payroll > Monthly AD (old emp_month_ad.php, BCS_EMP_MONTH_AD): pick the site
 * and employee, then add / edit the employee's allowances and deductions for single periods
 * (one row per AD code and period; an edited row needs authorization again) and Send For
 * Authorization. Only un-authorized rows can be deleted; nothing changes while the rows are
 * awaiting authorization.
 *
 * Opened from the "month_ad" task (`task`, by EppTaskOpen): the task's employee, read-only, with
 * Authorize / Reject on top.
 */
const EppMonthlyAd = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null);
  const [site, setSite] = useState("");
  const [employees, setEmployees] = useState({ site: "", list: [], loading: false });
  const [emp, setEmp] = useState(taskMode ? task.tranCode : "");
  const [loaded, setLoaded] = useState(null); // getMonthlyAd data
  const [loading, setLoading] = useState(taskMode);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    getMonthlyAdSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load monthly AD page", fallback: "Unable to load the page." });
        setSetup({ canEdit: false, sites: [], periods: [], adCodes: [], types: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async (code) => {
    setLoading(true);
    try {
      const res = await getMonthlyAd(code);
      if (!res?.status) throw new Error(res?.message || "Unable to load the monthly AD.");
      setLoaded(res.data);
    } catch (error) {
      handleError(error, { context: "Load monthly AD", fallback: "Unable to load the monthly AD." });
      setLoaded(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // From a task: the task's employee (loading starts true).
  useEffect(() => {
    if (!taskMode) return undefined;
    let active = true;
    getMonthlyAd(task.tranCode)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the monthly AD.");
        if (active) setLoaded(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load monthly AD", fallback: "Unable to load the monthly AD." });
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
      const res = await getMonthlyAdEmployees(next);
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
      const res = await sendMonthlyAd(loaded.employee.code);
      if (!res?.status) throw new Error(res?.message || "Unable to send for authorization.");
      notifySuccess(res.message || "Sent for authorization.");
      setLoaded(res.data);
    } catch (error) {
      handleError(error, { context: "Send monthly AD", fallback: "Unable to send for authorization." });
    } finally {
      setSending(false);
    }
  };

  const pageTitle = entry?.screen.name || "Monthly AD";
  if (setup === null) return <SDLPageLoader />;

  const readOnly = taskMode || !setup.canEdit;
  const locked = readOnly || Boolean(loaded?.inProcess);
  const formProps = { adCodes: setup.adCodes, periods: setup.periods, types: setup.types };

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
              Monthly Allowance and Deduction
              {loaded && <span className="epp-mst-count">{loaded.rows.length}</span>}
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
                <span>Select the site and employee to see and change their monthly allowances and deductions.</span>
              </div>
              {!readOnly && (
                <form className="epp-vnd-inline-form" onSubmit={(event) => event.preventDefault()}>
                  <MonthlyForm values={EMPTY} setField={() => {}} errors={{}} disabled isNew {...formProps} />
                  <div className="epp-vnd-form-actions">
                    <SaveButton onClick={() => {}} disabled />
                    <CancelButton onClick={() => {}} disabled />
                  </div>
                </form>
              )}
            </>
          )}

          {!loading && !loaded && taskMode && (
            <div className="text-center text-muted py-5">Unable to load this monthly AD.</div>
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
              </div>

              {!taskMode && loaded.inProcess && (
                <div className="epp-vnd-note">
                  <i className="ti ti-clock" />
                  <span>
                    These monthly AD rows are awaiting authorization. It can be changed once it's authorized or
                    rejected.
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
                rows={loaded.rows}
                title="Allowances and Deductions"
                noun="Ad Code"
                columns={COLUMNS}
                emptyRow={EMPTY}
                Form={MonthlyForm}
                formProps={formProps}
                validate={validate}
                describe={(row) => `${row.AD_CODE} (${row.MONTH_CODE})`}
                save={(row) => saveMonthlyAd(loaded.employee.code, row)}
                remove={(id) => deleteMonthlyAd(loaded.employee.code, id)}
                recordOf={(data) => data}
                onChanged={setLoaded}
                canDeleteRow={(row) => row.status === "N"}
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

export default EppMonthlyAd;
