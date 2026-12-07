import { useCallback, useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  deleteLeaveBalance,
  getAttendanceEmployees,
  getLeaveBalance,
  saveLeaveBalance,
  submitLeaveBalance,
} from "../../services/eppAttendanceService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { DateField, FieldError, FieldLabel, SelectField } from "./AttendanceFields";
import { fieldErrors, showDate } from "./attendanceUtils";
import "./eppAttendance.css";

const EMPTY_FORM = { id: "", lveCode: "", availDays: "", effDate: "", uptoDate: "" };

/** Throws when the response isn't OK (with its field errors). */
const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/*
 * EPP > Admin > Attendance > Leave Balance (old leave_balance.php).
 * Pick an employee (the "Find employee" box, or site then employee); their leave balances in
 * force today are listed. Add a balance with the form; Edit / Delete only while nothing of it
 * was consumed. When the employee has an open "Update Employees Leaves" task, the site and
 * employee stay fixed and Submit closes the task once the balances are in. Opened from that
 * task (`task` given, by EppTaskOpen), the task's employee opens.
 */
const EppLeaveBalance = ({ entry, task }) => {
  const [page, setPage] = useState(null); // {sites, employees, leaveCodes}
  const [site, setSite] = useState("");
  const [siteEmployees, setSiteEmployees] = useState([]);
  const [emp, setEmp] = useState(null); // {employee, rows, taskId}
  const [loadingEmp, setLoadingEmp] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "save" | "delete:<id>" | "submit"
  const formRef = useRef(null);

  // Opened from a task: its employee comes with the page.
  const taskEmp = task?.tranCode || "";
  useEffect(() => {
    let active = true;
    getLeaveBalance(taskEmp)
      .then((res) => {
        const data = ok(res, "Unable to load the page.");
        if (!active) return;
        setPage(data);
        if (data.employee) {
          setEmp({ employee: data.employee, rows: data.rows, taskId: data.taskId });
          setSite(data.employee.site);
          setSiteEmployees(data.siteEmployees);
        }
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load leave balance", fallback: "Unable to load the page." });
        setPage({ sites: [], employees: [], leaveCodes: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, [taskEmp]);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setErrors({});
  };

  const openEmployee = useCallback(async (code) => {
    resetForm();
    if (!code) {
      setEmp(null);
      return;
    }
    setLoadingEmp(true);
    try {
      const data = ok(await getLeaveBalance(code), "Unable to load the employee.");
      setEmp({ employee: data.employee, rows: data.rows, taskId: data.taskId });
      setSite(data.employee.site);
      setSiteEmployees(data.siteEmployees);
    } catch (error) {
      handleError(error, { context: "Load leave balance", fallback: "Unable to load the employee." });
    } finally {
      setLoadingEmp(false);
    }
  }, []);

  const changeSite = async (next) => {
    setSite(next);
    setEmp(null);
    setSiteEmployees([]);
    resetForm();
    if (!next) return;
    try {
      setSiteEmployees(ok(await getAttendanceEmployees("leave_balance", next), "Unable to load the employees.").employees);
    } catch (error) {
      handleError(error, { context: "Load employees", fallback: "Unable to load the employees." });
    }
  };

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSave = async () => {
    if (busy || !emp) return;
    const next = {};
    if (!form.id && !form.lveCode) next.lveCode = "Please select the leave code.";
    const days = form.availDays.trim();
    if (!days) next.availDays = "Please enter the available days.";
    else if (!/^\d{1,5}(\.\d)?$/.test(days)) next.availDays = "Enter a number with at most 1 decimal.";
    if (!form.effDate) next.effDate = "Please select the effective date.";
    if (!form.uptoDate) next.uptoDate = "Please select the effective upto date.";
    else if (form.effDate && form.uptoDate < form.effDate) next.uptoDate = "Effective upto can't be before the effective date.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }

    setBusy("save");
    try {
      const res = await saveLeaveBalance({ ...form, availDays: days, emp: emp.employee.code });
      const data = ok(res, "Unable to save.");
      notifySuccess(res.message);
      setEmp({ employee: data.employee, rows: data.rows, taskId: data.taskId });
      resetForm();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else handleError(error, { context: "Save leave balance", fallback: "Unable to save." });
    } finally {
      setBusy("");
    }
  };

  const handleDelete = async (row) => {
    if (busy) return;
    const yes = await confirmAction(
      `Delete the ${row.lveCode} balance?`,
      `${row.avail} day(s), ${showDate(row.effDate)} to ${showDate(row.uptoDate)}. This can't be undone.`,
    );
    if (!yes) return;
    setBusy(`delete:${row.id}`);
    try {
      const res = await deleteLeaveBalance(row.id, emp.employee.code);
      const data = ok(res, "Unable to delete.");
      notifySuccess(res.message);
      setEmp({ employee: data.employee, rows: data.rows, taskId: data.taskId });
      if (form.id === row.id) resetForm();
    } catch (error) {
      handleError(error, { context: "Delete leave balance", fallback: "Unable to delete." });
    } finally {
      setBusy("");
    }
  };

  const handleSubmit = async () => {
    if (busy) return;
    const yes = await confirmAction(
      "Submit the leave balances?",
      `This closes the "Update Employees Leaves" task of ${emp.employee.code} - ${emp.employee.name}.`,
    );
    if (!yes) return;
    setBusy("submit");
    try {
      const res = await submitLeaveBalance(emp.employee.code, emp.taskId);
      const data = ok(res, "Unable to submit.");
      notifySuccess(res.message);
      setEmp({ employee: data.employee, rows: data.rows, taskId: data.taskId });
    } catch (error) {
      handleError(error, { context: "Submit leave balance", fallback: "Unable to submit." });
    } finally {
      setBusy("");
    }
  };

  const pageTitle = entry?.screen.name || "Leave Balance";
  if (page === null) return <SDLPageLoader />;

  const locked = Boolean(emp?.taskId); // the task's employee stays fixed, as before
  const editing = Boolean(form.id);
  const rows = emp?.rows || [];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Admin" },
            { text: entry?.menu.name || "Attendance" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-att-head">
            <h5>Employee Leave Balances</h5>
            <div className="epp-att-find">
              <SDLReactSelect
                value={emp?.employee.code || ""}
                options={page.employees}
                onChange={(code) => openEmployee(code || "")}
                placeholder="Find employee..."
                isDisabled={locked || page.failed}
              />
            </div>
          </div>

          <div className="row g-3 mb-3">
            <div className="col-md-3 col-sm-6">
              <SelectField label="Site Code" required value={site} options={page.sites} onChange={changeSite} disabled={locked} />
            </div>
            <div className="col-md-5 col-sm-6">
              <SelectField
                label="Employee"
                required
                value={emp?.employee.code || ""}
                options={siteEmployees}
                onChange={openEmployee}
                disabled={locked || !site}
                placeholder={site ? "Please Select" : "Select the site first"}
              />
            </div>
          </div>

          {loadingEmp && <SDLPageLoader />}

          {emp && !loadingEmp && (
            <>
              <div className="epp-att-emp">
                <span>
                  <b>{emp.employee.code}</b> - {emp.employee.name}
                </span>
                <span className="epp-att-note">Pay site: {emp.employee.site}</span>
                {locked && <span className="badge bg-warning text-dark">Leave update task open</span>}
              </div>

              <form
                ref={formRef}
                className="epp-att-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSave();
                }}
                noValidate
              >
                <div className="row g-3">
                  <div className="col-lg-3 col-md-6">
                    <SelectField
                      label="Leave Code"
                      required={!editing}
                      value={form.lveCode}
                      options={page.leaveCodes}
                      onChange={(v) => setField("lveCode", v)}
                      error={errors.lveCode}
                      disabled={editing || busy === "save"}
                    />
                  </div>
                  <div className="col-lg-2 col-md-6">
                    <FieldLabel label="Available Days" required htmlFor="epp-lb-days" />
                    <input
                      id="epp-lb-days"
                      type="text"
                      inputMode="decimal"
                      className={`form-control text-end${errors.availDays ? " is-invalid" : ""}`}
                      value={form.availDays}
                      maxLength={6}
                      onChange={(event) => setField("availDays", event.target.value)}
                      disabled={busy === "save"}
                      autoComplete="off"
                    />
                    <FieldError error={errors.availDays} />
                  </div>
                  <div className="col-lg-2 col-md-6">
                    <DateField
                      label="Effective Date"
                      required
                      value={form.effDate}
                      onChange={(v) => setField("effDate", v)}
                      error={errors.effDate}
                      disabled={busy === "save"}
                    />
                  </div>
                  <div className="col-lg-2 col-md-6">
                    <DateField
                      label="Effective Upto"
                      required
                      value={form.uptoDate}
                      onChange={(v) => setField("uptoDate", v)}
                      minDate={form.effDate}
                      error={errors.uptoDate}
                      disabled={busy === "save"}
                    />
                  </div>
                  <div className="col-lg-3 col-md-12">
                    <label className="form-label d-none d-lg-block">&nbsp;</label>
                    <div className="epp-att-btns">
                      <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} isEditing={editing} />
                      <CancelButton onClick={resetForm} disabled={busy === "save"} />
                    </div>
                  </div>
                </div>
              </form>

              <div className="table-responsive">
                <table className="table table-bordered table-hover epp-att-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Description</th>
                      <th className="ctr">Effect From</th>
                      <th className="ctr">Effect To</th>
                      <th className="num">Available</th>
                      <th className="num">Consumed</th>
                      <th className="num">Balance</th>
                      <th className="ctr" style={{ width: 100 }}>
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="text-center text-muted">
                          No leave balance in force today.
                        </td>
                      </tr>
                    )}
                    {rows.map((row) => (
                      <tr key={row.id} className={form.id === row.id ? "epp-att-editing" : ""}>
                        <td className="fw-semibold">{row.lveCode}</td>
                        <td>{row.lveDesc}</td>
                        <td className="ctr">{showDate(row.effDate)}</td>
                        <td className="ctr">{showDate(row.uptoDate)}</td>
                        <td className="num">{row.avail || "0"}</td>
                        <td className="num">{row.cons || "0"}</td>
                        <td className="num fw-semibold">{row.bal || "0"}</td>
                        <td>
                          {row.canEdit ? (
                            <div className="epp-att-actions">
                              <EditButton
                                ariaLabel={`Edit ${row.lveCode}`}
                                disabled={Boolean(busy)}
                                onClick={() => {
                                  setForm({
                                    id: row.id,
                                    lveCode: row.lveCode,
                                    availDays: row.avail,
                                    effDate: row.effDate,
                                    uptoDate: row.uptoDate,
                                  });
                                  setErrors({});
                                }}
                              />
                              <DeleteButton
                                ariaLabel={`Delete ${row.lveCode}`}
                                loading={busy === `delete:${row.id}`}
                                disabled={Boolean(busy)}
                                onClick={() => handleDelete(row)}
                              />
                            </div>
                          ) : (
                            <div className="text-center epp-att-note">Leave taken</div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {emp.taskId && rows.length > 0 && (
                <div className="epp-att-submit">
                  <span className="epp-att-note">Balances entered? Submit closes the leave update task.</span>
                  <button type="button" className="btn btn-warning" onClick={handleSubmit} disabled={Boolean(busy)}>
                    {busy === "submit" ? "Processing..." : "Submit"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppLeaveBalance;
