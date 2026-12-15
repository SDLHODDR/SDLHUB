import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { deleteDmsTaskDoc, getDmsTask, openDmsDoc, saveDmsTaskLog } from "../../services/eppDmsService";
import { DateField, FieldError, FieldLabel } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const EMPTY = { ASON_DATE: "", REMARKS: "" };

/*
 * DMS Task (old proj_trandetail.php), opened from a "project_tran_task" task: one stage of a
 * DMS run. The stage's employee (or the DMS owner) records progress (date, remarks and
 * documents); the log lists this stage's entries and those of the stages it depends on.
 * The task closes when the DMS owner closes the transaction.
 */
const EppDmsTask = ({ task }) => {
  const [record, setRecord] = useState(null); // record | { failed }
  const [values, setValues] = useState(EMPTY);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");
  const boxRef = useRef(null);
  const fileRef = useRef(null);
  const id = task?.tranCode || "";

  useEffect(() => {
    let active = true;
    getDmsTask(id)
      .then((res) => active && setRecord(ok(res, "Unable to load the DMS task.").record))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "DMS Task", fallback: "Unable to load the DMS task." });
        setRecord({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [id]);

  const set = (key, v) => {
    setValues((p) => ({ ...p, [key]: v }));
    setErrors((p) => ({ ...p, [key]: "" }));
  };

  const clear = () => {
    setValues(EMPTY);
    setFiles([]);
    setErrors({});
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = async () => {
    const e = {};
    if (!values.ASON_DATE) e.ASON_DATE = "Please select the date.";
    if (!values.REMARKS.trim()) e.REMARKS = "Please enter the remarks.";
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    setSaving(true);
    try {
      const res = await saveDmsTaskLog(id, { ASON_DATE: values.ASON_DATE, REMARKS: values.REMARKS.trim() }, files);
      setRecord(ok(res, "Unable to save the progress.").record);
      clear();
      notifySuccess(res.message || "Saved successfully.");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "DMS Task", fallback: "Unable to save the progress." });
    } finally {
      setSaving(false);
    }
  };

  const removeDoc = async (d) => {
    if (!(await confirmAction("Are you sure?", `Remove "${d.name}"? You won't be able to revert this!`))) return;
    setDeleting(d.id);
    try {
      const res = await deleteDmsTaskDoc(id, d.id);
      setRecord(ok(res, "Unable to remove the document.").record);
      notifySuccess(res.message || "Document removed.");
    } catch (error) {
      handleError(error, { context: "DMS Task", fallback: "Unable to remove the document." });
    } finally {
      setDeleting("");
    }
  };

  const openDoc = (d) =>
    openDmsDoc(d.id).catch((error) => handleError(error, { context: "Open document", fallback: "Unable to open the document." }));

  const pageTitle = task?.name || "DMS Task";
  if (record === null) return <SDLPageLoader />;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: pageTitle }]} />
      </div>

      {record.failed ? (
        <div className="card">
          <div className="card-body text-center text-muted py-4">This DMS task can't be shown.</div>
        </div>
      ) : (
        <div className="card">
          <div className="card-body" ref={boxRef}>
            <div className="epp-atr-facts mb-3">
              {[
                ["DMS Label", record.label],
                ["Description", record.description],
                ["Transaction", `${showDate(record.tranDate)}${record.tranRemarks ? ` - ${record.tranRemarks}` : ""}`],
                ["Stage Label", record.stage],
                ["Employee", record.employee],
                ["Start Date", showDate(record.start)],
                ["End Date", showDate(record.end)],
                ["Actual Start", showDate(record.actualStart)],
                ["Stage Status", record.status],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <b>{value || "-"}</b>
                </div>
              ))}
            </div>

            {record.canLog ? (
              <>
                <div className="row g-3">
                  <div className="col-xl-3 col-md-4">
                    <DateField label="Date" required value={values.ASON_DATE} onChange={(v) => set("ASON_DATE", v)} error={errors.ASON_DATE} disabled={saving} />
                  </div>
                  <div className="col-xl-6 col-md-8">
                    <FieldLabel label="Remarks" required htmlFor="dms-task-remarks" />
                    <input
                      id="dms-task-remarks"
                      type="text"
                      maxLength={500}
                      className={`form-control${errors.REMARKS ? " is-invalid" : ""}`}
                      value={values.REMARKS}
                      onChange={(e) => set("REMARKS", e.target.value)}
                      disabled={saving}
                    />
                    <FieldError error={errors.REMARKS} />
                  </div>
                  <div className="col-xl-6 col-md-8">
                    <FieldLabel label="Documents" htmlFor="dms-task-docs" />
                    <input
                      id="dms-task-docs"
                      ref={fileRef}
                      type="file"
                      multiple
                      accept={DOC_ACCEPT}
                      className={`form-control${errors.DOC_URL ? " is-invalid" : ""}`}
                      onChange={(e) => {
                        setFiles(Array.from(e.target.files || []));
                        setErrors((p) => ({ ...p, DOC_URL: "" }));
                      }}
                      disabled={saving}
                    />
                    {errors.DOC_URL ? <FieldError error={errors.DOC_URL} /> : <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB each; choose several at once.</div>}
                  </div>
                </div>
                <div className="d-flex justify-content-center gap-2 mt-3">
                  <SaveButton onClick={save} isSubmitting={saving} />
                  <CancelButton onClick={clear} disabled={saving} />
                </div>
              </>
            ) : (
              <div className="alert alert-light border mb-0">
                {record.status === "Closed" || record.tranStatus === "Closed"
                  ? "This stage is closed."
                  : "Progress can be recorded by the stage's employee or the DMS owner, while the stage is in progress."}
              </div>
            )}

            <h6 className="epp-atr-section mt-4">Log</h6>
            <div className="epp-atr-scroll">
              <table className="epp-atr-grid" style={{ minWidth: 820 }}>
                <thead>
                  <tr>
                    <th style={{ width: 50 }}>Sr</th>
                    <th style={{ width: 110 }}>Date</th>
                    <th style={{ width: "16%" }}>Stage</th>
                    <th style={{ width: "20%" }}>Employee</th>
                    <th>Remarks</th>
                    <th style={{ width: "24%" }}>Document</th>
                  </tr>
                </thead>
                <tbody>
                  {record.log.map((l, i) => (
                    <tr key={l.id}>
                      <td className="text-center">{i + 1}</td>
                      <td className="text-center text-nowrap">{showDate(l.date)}</td>
                      <td>{l.stage}</td>
                      <td>{l.emp}</td>
                      <td style={{ whiteSpace: "pre-wrap" }}>{l.remarks}</td>
                      <td>
                        {l.docs.map((d) => (
                          <div key={d.id} className="d-flex align-items-center gap-2">
                            <button type="button" className="btn btn-sm btn-link p-0 text-start" onClick={() => openDoc(d)}>
                              <i className="ti ti-download me-1" />
                              {d.name}
                            </button>
                            {l.canDelete && (
                              <button
                                type="button"
                                className="btn btn-sm btn-link p-0 text-danger"
                                title="Remove document"
                                aria-label={`Remove ${d.name}`}
                                onClick={() => removeDoc(d)}
                                disabled={deleting === d.id}
                              >
                                <i className="ti ti-trash" />
                              </button>
                            )}
                          </div>
                        ))}
                      </td>
                    </tr>
                  ))}
                  {record.log.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center text-muted">No data found</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default EppDmsTask;
