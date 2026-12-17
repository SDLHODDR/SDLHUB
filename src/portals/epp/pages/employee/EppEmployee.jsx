import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppTabs from "../../components/common/EppTabs";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import EppTaskApproval from "../tasks/EppTaskApproval";
import VendorBasicForm from "../vendor/common/VendorBasicForm";
import { getEmployee, getEmployeeSetup, saveEmployee } from "../../services/eppEmployeeService";
import EmployeeInfo from "./EmployeeInfo";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppEmployee.css";

const TABS = [
  { key: "basic", label: "Basic Info", icon: "ti ti-id" },
  { key: "other", label: "Other Info", icon: "ti ti-settings" },
];
const STATUS = { A: ["Active", "bg-success"], N: ["Inactive", "bg-secondary"] };

// Other Info, as the old page: [name, label, type, optionsKey, required].
const SECTIONS = [
  {
    fields: [
      ["EMP_SITE", "Employee Site", "select", "sites"],
      ["PAY_SITE", "Payment Site", "select", "sites"],
      ["WORK_SITE", "Work Site", "select", "sites"],
      ["SITE_CODE_IBCA", "IBCA Site", "select", "sites", true],
      ["SITE_CODE_PAYMENT", "Salary Site", "select", "sites", true],
      ["CADRE", "Cadre", "select", "cadres"],
      ["ACCT_CODE_SAL", "Salary A/c", "select", "accounts", true],
      ["CCTR_CODE_SAL", "Cost Center", "select", "cctrs", true],
      ["ACCT_CODE_EXP", "Expense A/c", "select", "accounts"],
      ["ACCT_CODE_EXP_CR", "Expense Cr A/c", "select", "accounts"],
      ["PROC_GROUP", "Payroll Group", "select", "payrollGroups", true],
      ["WORK_SHIFT", "Work Shift", "select", "shifts"],
      ["HOL_TBLNO", "Holiday Calendar", "select", "holidays"],
      ["COFF_OT_FLAG", "Extra Hours", "select", "extraHours"],
      ["SHORT_NAME", "Cheque Name", "text", null, true],
      ["WITH_HELD_FPF", "FPF Applicability", "select", "fpf"],
      ["TEL_EXTN", "Telephone Extension", "text"], // shown in ePortal > Reports > Telephone Extension List
    ],
  },
  {
    title: "Task Authorization",
    icon: "ti ti-user-check",
    fields: [
      ["EMP_CODE_ATTD", "Attendance", "select", "employees"],
      ["EMP_CODE_PAYROLL", "Payroll", "select", "employees"],
      ["QC_ASSIGNEE", "QC Assignee", "select", "employees"],
      ["EMP_CODE_ATTD_MAIL", "Attendance Mail", "select", "employees"],
    ],
  },
];

/*
 * EPP > System > Employee Master > Employee (old employee.php): pick an employee; Basic Info is
 * HR's details (read-only), Other Info the EPP settings (Update). Employees come from HR, so
 * there is no Add New.
 *
 * Opened from the employee task (`task`, by EppTaskOpen): that employee on Other Info, with
 * Close Task on top (closes once IBCA site, salary A/c, cost center and payroll group are saved).
 */
const EppEmployee = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState(taskMode ? task.tranCode : "");
  const [result, setResult] = useState({ key: null, data: null });
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState(taskMode ? "other" : "basic");

  useEffect(() => {
    let active = true;
    getEmployeeSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the employee page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load employee page", fallback: "Unable to load the employee page." });
        setSetup({ canEdit: false, employees: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const requestKey = selected ? `${selected}/${reload}` : null;
  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    getEmployee(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the employee.");
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load employee", fallback: "Unable to load the employee." });
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [requestKey, selected]);

  const pickerOptions = useMemo(
    () => (setup?.employees || []).map((e) => ({ value: e.code, label: e.label })),
    [setup],
  );

  const pageTitle = entry?.screen.name || "Employee";
  if (setup === null) return <SDLPageLoader />;

  const loading = Boolean(requestKey) && result.key !== requestKey;
  const record = selected && !loading ? result.data : null;
  // Changed by Employee screen users, and by the task's closer while it is open.
  const canChange = setup.canEdit || (taskMode && task.status === "O" && task.canDecide);
  const status = STATUS[record?.status] || [record?.status || "-", "bg-secondary"];

  // The record's bar, notes and open tab (inside the tabs' frame).
  const pageBody = (
    <>
      {loading && <SDLPageLoader />}

      {selected && !loading && !record && (
        <div className="text-center text-muted py-5">Unable to load this employee.</div>
      )}

      {record && (
        <div className="epp-vnd-head">
          <span className="epp-vnd-code">
            {record.code}
            {record.name && <> - {record.name}</>}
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

      {record && !taskMode && record.openTask && (
        <div className="epp-vnd-note">
          <i className="ti ti-clock" />
          <span>
            This employee's task is open: fill in IBCA Site, Salary Site, Salary A/c, Cost Center and Payroll Group in
            Other Info, then close the task.
          </span>
        </div>
      )}

      {/* No employee picked: both tabs show empty; Save asks to pick one first. */}
      {(record || !selected) && tab === "basic" && <EmployeeInfo info={record?.info || {}} />}

      {(record || !selected) && tab === "other" && (
        <VendorBasicForm
          key={record ? `${record.code}/${record.changedOn}/${reload}` : "empty"}
          noun="Employee"
          record={record}
          setup={setup}
          readOnly={!canChange}
          saveBlocked={record ? "" : "Please select an employee first."}
          sections={SECTIONS}
          sizesTable="BCS_EMPLOYEE"
          save={(values) => saveEmployee(record?.code || "", values, taskMode ? task.id : "")}
          onSaved={(data) => setResult({ key: requestKey, data })}
          onCancel={taskMode ? undefined : () => setSelected("")}
        />
      )}
    </>
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Employee" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "System" },
                  { text: entry?.menu.name || "Employee Master" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          closeOnly
          onDecided={(next) => {
            onTaskChange?.(next);
            setReload((v) => v + 1);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {record || taskMode ? "Employee Details" : "Employees"}
              {!record && !taskMode && <span className="epp-mst-count">{pickerOptions.length}</span>}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <EppChangeLogButton screen="employee" code={selected} disabled={setup.failed} />
                <div className="epp-vnd-picker">
                  <SDLReactSelect
                    value={selected}
                    options={pickerOptions}
                    onChange={(next) => next && next !== selected && setSelected(next)}
                    placeholder={`Select employee (${pickerOptions.length})`}
                    isClearable={false}
                    isDisabled={setup.failed}
                  />
                </div>
              </div>
            )}
          </div>

          {record || !selected ? (
            <EppTabs tabs={TABS} active={tab} onChange={setTab}>
              {pageBody}
            </EppTabs>
          ) : (
            pageBody
          )}
        </div>
      </div>
    </>
  );
};

export default EppEmployee;
