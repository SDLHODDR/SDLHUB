import { useCallback, useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../shared/components/buttons/DeleteButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  confirmCompOff,
  deleteCompOff,
  getAttendanceEmployees,
  getCompOff,
  saveCompOff,
} from "../../services/eppAttendanceService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { DateField, FieldError, FieldLabel, SelectField } from "./AttendanceFields";
import { fieldErrors, showDate } from "./attendanceUtils";
import "./eppAttendance.css";

const EMPTY_FORM = { id: "", date: "", days: "", remarks: "" };
const REMARKS_MAX = 40;

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

/*
 * EPP > Admin > Attendance > Credit Comp Off (old attd_compoff.php).
 * Pick an employee (the "Find employee" box lists those with comp off, or site then employee);
 * their comp off of the EPP year is listed. Save adds an unauthorized one (one per date);
 * Edit / Delete while unauthorized. Confirm authorizes the one being edited: its days go to
 * the employee's comp-off leave balance.
 */
const EppCompOff = ({ entry }) => {
  const [page, setPage] = useState(null); // {sites, employees, days, window}
  const [site, setSite] = useState("");
  const [siteEmployees, setSiteEmployees] = useState([]);
  const [emp, setEmp] = useState(null); // {employee, rows}
  const [loadingEmp, setLoadingEmp] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "save" | "confirm" | "delete:<id>"
  const formRef = useRef(null);

  useEffect(() => {
    let active = true;
    getCompOff()
      .then((res) => active && setPage(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load comp off", fallback: "Unable to load the page." });
        setPage({ sites: [], employees: [], days: [], window: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setErrors({});
  };

  // Server data after a change: the employee's rows and the header list.
  const applyData = (data) => {
    setEmp({ employee: data.employee, rows: data.rows });
    if (data.employees) setPage((prev) => ({ ...prev, employees: data.employees }));
  };

  const openEmployee = useCallback(async (code) => {
    resetForm();
    if (!code) {
      setEmp(null);
      return;
    }
    setLoadingEmp(true);
    try {
      const data = ok(await getCompOff(code), "Unable to load the employee.");
      setEmp({ employee: data.employee, rows: data.rows });
      setSite(data.employee.site);
      setSiteEmployees(data.siteEmployees);
    } catch (error) {
      handleError(error, { context: "Load comp off", fallback: "Unable to load the employee." });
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
      setSiteEmployees(ok(await getAttendanceEmployees("compoff", next), "Unable to load the employees.").employees);
    } catch (error) {
      handleError(error, { context: "Load employees", fallback: "Unable to load the employees." });
    }
  };

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  // A date the employee already has (other than the one being edited).
  const dateTaken = (date) => emp?.rows.some((r) => r.date === date && r.id !== form.id);

  const validate = () => {
    const next = {};
    if (!form.date) next.date = "Please select the date.";
    else if (dateTaken(form.date)) next.date = "Comp off for this date already exists for the employee.";
    if (!form.days) next.days = "Please select the days.";
    if (form.remarks.trim().length > REMARKS_MAX) next.remarks = `Remarks can be at most ${REMARKS_MAX} characters.`;
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (busy || !emp || !validate()) return;
    setBusy("save");
    try {
      const res = await saveCompOff({ ...form, remarks: form.remarks.trim(), emp: emp.employee.code });
      applyData(ok(res, "Unable to save."));
      notifySuccess(res.message);
      resetForm();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else handleError(error, { context: "Save comp off", fallback: "Unable to save." });
    } finally {
      setBusy("");
    }
  };

  // Confirm the comp off being edited (as saved: unsaved changes must be saved first).
  const handleConfirm = async () => {
    if (busy || !form.id) return;
    const saved = emp.rows.find((r) => r.id === form.id);
    if (!saved) return;
    if (saved.date !== form.date || saved.days !== form.days || saved.remarks !== form.remarks.trim()) {
      setErrors({ confirm: "You changed this comp off: click Update first, then Confirm." });
      return;
    }
    const yes = await confirmAction(
      "Authorize this comp off?",
      `${emp.employee.code} - ${emp.employee.name}: ${saved.days} day(s) for ${showDate(saved.date)} will be added to the comp-off leave balance.`,
    );
    if (!yes) return;
    setBusy("confirm");
    try {
      const res = await confirmCompOff(form.id, emp.employee.code);
      applyData(ok(res, "Unable to authorize."));
      notifySuccess(res.message);
      resetForm();
    } catch (error) {
      handleError(error, { context: "Authorize comp off", fallback: "Unable to authorize." });
    } finally {
      setBusy("");
    }
  };

  const handleDelete = async (row) => {
    if (busy) return;
    const yes = await confirmAction("Delete this comp off?", `${row.days} day(s) for ${showDate(row.date)}. This can't be undone.`);
    if (!yes) return;
    setBusy(`delete:${row.id}`);
    try {
      const res = await deleteCompOff(row.id, emp.employee.code);
      applyData(ok(res, "Unable to delete."));
      notifySuccess(res.message);
      if (form.id === row.id) resetForm();
    } catch (error) {
      handleError(error, { context: "Delete comp off", fallback: "Unable to delete." });
    } finally {
      setBusy("");
    }
  };

  const pageTitle = entry?.screen.name || "Credit Comp Off";
  if (page === null) return <SDLPageLoader />;

  const editing = Boolean(form.id);
  const rows = emp?.rows || [];
  const dayOptions = (page.days || []).map((d) => ({ value: d, label: d }));
  const [winFrom, winTo] = page.window || [];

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
            <h5>Comp Off Credit</h5>
            <div className="epp-att-find">
              <SDLReactSelect
                value={emp?.employee.code || ""}
                options={page.employees}
                onChange={(code) => openEmployee(code || "")}
                placeholder="Find employee with comp off..."
                isDisabled={page.failed}
              />
            </div>
          </div>

          <div className="row g-3 mb-3">
            <div className="col-md-3 col-sm-6">
              <SelectField label="Site Code" required value={site} options={page.sites} onChange={changeSite} />
            </div>
            <div className="col-md-5 col-sm-6">
              <SelectField
                label="Employee"
                required
                value={emp?.employee.code || ""}
                options={siteEmployees}
                onChange={openEmployee}
                disabled={!site}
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
                  <div className="col-lg-2 col-md-4">
                    <DateField
                      label="Date"
                      required
                      value={form.date}
                      onChange={(v) => {
                        setField("date", v);
                        if (v && dateTaken(v)) setErrors((prev) => ({ ...prev, date: "Comp off for this date already exists for the employee." }));
                      }}
                      error={errors.date}
                      disabled={Boolean(busy)}
                    />
                  </div>
                  <div className="col-lg-2 col-md-3">
                    <SelectField
                      label="Days"
                      required
                      value={form.days}
                      options={dayOptions}
                      onChange={(v) => setField("days", v)}
                      error={errors.days}
                      disabled={Boolean(busy)}
                    />
                  </div>
                  <div className="col-lg-4 col-md-5">
                    <FieldLabel label="Remarks" htmlFor="epp-co-remarks" />
                    <input
                      id="epp-co-remarks"
                      type="text"
                      className={`form-control${errors.remarks ? " is-invalid" : ""}`}
                      value={form.remarks}
                      maxLength={REMARKS_MAX}
                      onChange={(event) => setField("remarks", event.target.value)}
                      disabled={Boolean(busy)}
                      autoComplete="off"
                    />
                    <FieldError error={errors.remarks} />
                  </div>
                  <div className="col-lg-4 col-md-12">
                    <label className="form-label d-none d-lg-block">&nbsp;</label>
                    <div className="epp-att-btns">
                      <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} isEditing={editing} disabled={Boolean(busy)} />
                      {editing && (
                        <button type="button" className="btn btn-success" onClick={handleConfirm} disabled={Boolean(busy)}>
                          {busy === "confirm" ? "Processing..." : "Confirm"}
                        </button>
                      )}
                      <CancelButton onClick={resetForm} disabled={Boolean(busy)} />
                    </div>
                    <FieldError error={errors.confirm} />
                  </div>
                </div>
              </form>

              <div className="table-responsive">
                <table className="table table-bordered table-hover epp-att-table">
                  <thead>
                    <tr>
                      <th className="ctr" style={{ width: 60 }}>
                        No
                      </th>
                      <th className="ctr">Date</th>
                      <th className="num">Days</th>
                      <th>Remarks</th>
                      <th>Status</th>
                      <th className="ctr" style={{ width: 100 }}>
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="text-center text-muted">
                          No comp off from {showDate(winFrom)} to {showDate(winTo)}.
                        </td>
                      </tr>
                    )}
                    {rows.map((row, i) => (
                      <tr key={row.id} className={form.id === row.id ? "epp-att-editing" : ""}>
                        <td className="ctr">{i + 1}</td>
                        <td className="ctr">{showDate(row.date)}</td>
                        <td className="num">{row.days}</td>
                        <td>{row.remarks}</td>
                        <td>
                          <Badge text={row.statusText} className={row.status === "A" ? "bg-success" : "bg-warning"} />
                          {row.status === "A" && row.authBy && (
                            <div className="epp-att-note">
                              by {row.authBy}
                              {row.authOn && ` on ${row.authOn}`}
                            </div>
                          )}
                        </td>
                        <td>
                          {row.status === "N" && (
                            <div className="epp-att-actions">
                              <EditButton
                                ariaLabel={`Edit ${showDate(row.date)}`}
                                disabled={Boolean(busy)}
                                onClick={() => {
                                  setForm({ id: row.id, date: row.date, days: row.days, remarks: row.remarks });
                                  setErrors({});
                                }}
                              />
                              <DeleteButton
                                ariaLabel={`Delete ${showDate(row.date)}`}
                                loading={busy === `delete:${row.id}`}
                                disabled={Boolean(busy)}
                                onClick={() => handleDelete(row)}
                              />
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppCompOff;
