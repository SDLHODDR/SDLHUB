import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getDmsOwners, getDmsSetup, saveDmsSetup, saveDmsStage } from "../../services/eppDmsService";
import { DateField, SelectField } from "../attendance/AttendanceFields";
import { fieldErrors } from "../attendance/attendanceUtils";
import { TextField } from "../ticketBook/ticketBookFields";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const EMPTY = { label: "", descr: "", site: "", freqDays: "", nextExec: "", execDays: "", notcDays: "", profile: "", owner: "" };
const EMPTY_STAGE = { id: "", label: "", descr: "", depend: "", execDays: "" };
const digits = (v) => v.replace(/\D/g, "");

/*
 * EPP > Admin > Transaction > DMS Setup (old proj_mst.php). A DMS is a recurring job: site,
 * frequency, next execution date, execution and notice days, profile and owner (a user of
 * that profile). Once saved, its stages are added below (label, description, the stage it
 * depends on and its days). Required fields have a red *; errors show under the field.
 */
const EppDmsSetup = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { list, options } | { failed }
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [owners, setOwners] = useState([]);
  const [stage, setStage] = useState(EMPTY_STAGE);
  const [errors, setErrors] = useState({});
  const [stageErrors, setStageErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingStage, setSavingStage] = useState(false);
  const formRef = useRef(null);
  const stageRef = useRef(null);
  const seq = useRef(0);

  const show = (rec) => {
    setRecord(rec);
    setForm(rec ? { ...EMPTY, ...rec } : EMPTY);
    setStage(EMPTY_STAGE);
    setErrors({});
    setStageErrors({});
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const data = ok(await getDmsSetup(id), "Unable to load the DMS setup.");
      if (mine !== seq.current) return;
      setSetup({ list: data.list || [], options: data.options || {} });
      setOwners(data.owners || []);
      show(data.record || null);
    } catch (error) {
      if (mine !== seq.current) return;
      handleError(error, { context: "DMS Setup", fallback: "Unable to load the DMS setup." });
      setSetup((prev) => prev || { failed: true, list: [], options: {} });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (key) => (value) => {
    setForm((p) => ({ ...p, [key]: value }));
    setErrors((p) => ({ ...p, [key]: "" }));
  };

  const chooseProfile = async (value) => {
    setForm((p) => ({ ...p, profile: value, owner: "" }));
    setErrors((p) => ({ ...p, profile: "", owner: "" }));
    setOwners([]);
    if (!value) return;
    try {
      setOwners(ok(await getDmsOwners(value), "Unable to load the owners.") || []);
    } catch (error) {
      handleError(error, { context: "DMS Setup", fallback: "Unable to load the owners." });
    }
  };

  const validate = () => {
    const e = {};
    if (!form.label.trim()) e.label = "Please enter the title.";
    if (!form.descr.trim()) e.descr = "Please enter the description.";
    if (!form.site) e.site = "Please select the site.";
    if (!String(form.freqDays).trim()) e.freqDays = "Please enter the frequency days.";
    if (!form.nextExec) e.nextExec = "Please enter the next execution date.";
    if (!String(form.execDays).trim()) e.execDays = "Please enter the execution days.";
    if (!String(form.notcDays).trim()) e.notcDays = "Please enter the notice days.";
    if (!form.profile) e.profile = "Please select the profile.";
    if (!form.owner) e.owner = "Please select the owner.";
    return e;
  };

  const handleSave = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setSaving(true);
    try {
      const res = await saveDmsSetup({ ...form, id: record?.id || "" });
      const saved = ok(res, "Unable to save the DMS.");
      notifySuccess(res.message);
      if (!record) setSetup((p) => ({ ...p, list: [...p.list, { value: saved.id, label: saved.label }] }));
      else setSetup((p) => ({ ...p, list: p.list.map((o) => (o.value === saved.id ? { value: saved.id, label: saved.label } : o)) }));
      show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        setTimeout(() => focusFirstInvalid(formRef.current));
      } else handleError(error, { context: "DMS Setup", fallback: "Unable to save the DMS." });
    } finally {
      setSaving(false);
    }
  };

  const setS = (key) => (value) => {
    setStage((p) => ({ ...p, [key]: value }));
    setStageErrors((p) => ({ ...p, [key]: "" }));
  };

  const handleSaveStage = async () => {
    const e = {};
    if (!stage.label.trim()) e.label = "Please enter the label.";
    if (!stage.descr.trim()) e.descr = "Please enter the description.";
    if (!String(stage.execDays).trim()) e.execDays = "Please enter the execution days.";
    setStageErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(stageRef.current);
      return;
    }
    setSavingStage(true);
    try {
      const res = await saveDmsStage({ ...stage, projId: record.id });
      const saved = ok(res, "Unable to save the stage.");
      notifySuccess(res.message);
      setRecord(saved);
      setStage(EMPTY_STAGE);
      setStageErrors({});
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setStageErrors(fe);
      else handleError(error, { context: "DMS Setup", fallback: "Unable to save the stage." });
    } finally {
      setSavingStage(false);
    }
  };

  const pageTitle = entry?.screen.name || "DMS Setup";
  if (setup === null) return <SDLPageLoader />;

  const busy = loading || saving || savingStage || setup.failed;
  const opts = setup.options || {};
  const dependOptions = (record?.stages || [])
    .filter((s) => s.id !== stage.id)
    .map((s) => ({ value: s.id, label: s.label }));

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
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-atr-toolbar">
            <h5 className="epp-atr-title">
              {record ? "DMS Details" : "New DMS"}
              <span className="epp-atr-count">{setup.list.length} DMS</span>
            </h5>
            <div className="epp-atr-picker">
              <SDLReactSelect
                value={record?.id || ""}
                options={setup.list}
                onChange={(v) => load(v || "")}
                placeholder="Open a DMS"
                isClearable
                isDisabled={busy}
              />
            </div>
          </div>

          <div ref={formRef}>
            <div className="row g-3">
              <div className="col-xl-3 col-md-4">
                <TextField id="dms-label" label="Title" required plain value={form.label} onChange={set("label")} error={errors.label} disabled={busy} maxLength={100} />
              </div>
              <div className="col-xl-6 col-md-8">
                <TextField id="dms-descr" label="Description" required plain value={form.descr} onChange={set("descr")} error={errors.descr} disabled={busy} maxLength={500} />
              </div>
            </div>
            <div className="row g-3 mt-0">
              <div className="col-xl-3 col-md-4">
                <SelectField label="Site Code" required value={form.site} options={opts.sites || []} onChange={set("site")} error={errors.site} disabled={busy} placeholder="Please select" />
              </div>
              <div className="col-xl-3 col-md-4">
                <TextField id="dms-freq" label="Frequency Days" required plain inputMode="numeric" value={form.freqDays} onChange={(v) => set("freqDays")(digits(v))} error={errors.freqDays} disabled={busy} maxLength={5} />
              </div>
              <div className="col-xl-3 col-md-4">
                <DateField label="Next Execution Date" required value={form.nextExec} onChange={set("nextExec")} error={errors.nextExec} disabled={busy} />
              </div>
              <div className="col-xl-3 col-md-4">
                <TextField id="dms-exec" label="Execution Days" required plain inputMode="numeric" value={form.execDays} onChange={(v) => set("execDays")(digits(v))} error={errors.execDays} disabled={busy} maxLength={5} />
              </div>
            </div>
            <div className="row g-3 mt-0">
              <div className="col-xl-3 col-md-4">
                <TextField id="dms-notc" label="Notice [Days]" required plain inputMode="numeric" value={form.notcDays} onChange={(v) => set("notcDays")(digits(v))} error={errors.notcDays} disabled={busy} maxLength={2} />
              </div>
              <div className="col-xl-3 col-md-4">
                <SelectField label="Profile" required value={form.profile} options={opts.profiles || []} onChange={chooseProfile} error={errors.profile} disabled={busy} placeholder="Please select" />
              </div>
              <div className="col-xl-3 col-md-4">
                <SelectField label="Owner" required value={form.owner} options={owners} onChange={set("owner")} error={errors.owner} disabled={busy || !form.profile} placeholder={form.profile && !owners.length ? "No users in this profile" : "Please select"} />
              </div>
            </div>
            <div className="epp-atr-btns">
              <SaveButton onClick={handleSave} isSubmitting={saving} isEditing={Boolean(record)} disabled={busy} />
              <CancelButton onClick={() => (record ? load("") : show(null))} disabled={saving} />
            </div>
          </div>

          {record && (
            <>
              <div className="epp-atr-section">
                <i className="ti ti-list-details" /> Stages
                <span className="epp-atr-count">{record.stages.length}</span>
              </div>
              <div ref={stageRef}>
                <div className="row g-3">
                  <div className="col-xl-3 col-md-4">
                    <TextField id="stg-label" label="Label" required plain value={stage.label} onChange={setS("label")} error={stageErrors.label} disabled={busy} maxLength={100} />
                  </div>
                  <div className="col-xl-5 col-md-8">
                    <TextField id="stg-descr" label="Description" required plain value={stage.descr} onChange={setS("descr")} error={stageErrors.descr} disabled={busy} maxLength={500} />
                  </div>
                  <div className="col-xl-2 col-md-4">
                    <SelectField label="Dependent" value={stage.depend} options={dependOptions} onChange={setS("depend")} error={stageErrors.depend} disabled={busy} placeholder="None" clearable />
                  </div>
                  <div className="col-xl-2 col-md-4">
                    <TextField id="stg-days" label="Execution Days" required plain inputMode="numeric" value={stage.execDays} onChange={(v) => setS("execDays")(digits(v))} error={stageErrors.execDays} disabled={busy} maxLength={5} />
                  </div>
                </div>
                <div className="epp-atr-btns">
                  <SaveButton onClick={handleSaveStage} isSubmitting={savingStage} isEditing={Boolean(stage.id)} disabled={busy}>
                    {stage.id ? "Update Stage" : "Add Stage"}
                  </SaveButton>
                  <CancelButton
                    onClick={() => {
                      setStage(EMPTY_STAGE);
                      setStageErrors({});
                    }}
                    disabled={savingStage}
                  />
                </div>
              </div>

              <div className="epp-atr-scroll mt-3">
                <table className="epp-atr-grid">
                  <thead>
                    <tr>
                      <th className="text-center" style={{ width: "5%" }}>
                        Sr
                      </th>
                      <th style={{ width: "20%" }}>Label</th>
                      <th>Description</th>
                      <th style={{ width: "20%" }}>Dependent</th>
                      <th className="num" style={{ width: "11%" }}>
                        Execution Day
                      </th>
                      <th className="text-center" style={{ width: "6%" }}>
                        Edit
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {record.stages.map((s, i) => (
                      <tr key={s.id} className={stage.id === s.id ? "table-active" : ""}>
                        <td className="text-center">{i + 1}</td>
                        <td>{s.label}</td>
                        <td>{s.descr}</td>
                        <td>{s.dependLabel}</td>
                        <td className="num">{s.execDays}</td>
                        <td className="text-center">
                          <button
                            type="button"
                            className="btn btn-sm btn-link p-0"
                            title="Edit stage"
                            disabled={busy}
                            onClick={() => {
                              setStage({ id: s.id, label: s.label, descr: s.descr, depend: s.depend, execDays: s.execDays });
                              setStageErrors({});
                            }}
                          >
                            <i className="ti ti-edit fs-5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {record.stages.length === 0 && (
                      <tr>
                        <td colSpan={6} className="text-center text-muted">
                          No stages yet.
                        </td>
                      </tr>
                    )}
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

export default EppDmsSetup;
