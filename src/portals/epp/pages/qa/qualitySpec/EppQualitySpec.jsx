import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import {
  deleteQualitySpecTech,
  getQualitySpec,
  saveQualitySpec,
  saveQualitySpecTech,
  sendQualitySpec,
} from "../../../services/eppQualitySpecService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok, withValue } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "./qualitySpec.css";

const TITLE = "QC Specification";
const EMPTY = { code: "", type: "", descr: "", expected: "" };
const EMPTY_TECH = { id: "", seq: "", label: "", alias: "", unit: "" };
const valuesOf = (s) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, s[k] ?? ""]));
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };
const FAILED = { failed: true, list: [], options: { types: [], units: [] }, sizes: {} };

const COLUMNS = [
  { field: "code", header: "Code", sortable: true, className: "fw-semibold", style: { width: "90px" } },
  { field: "descr", header: "Description", sortable: true },
  { field: "typeText", header: "Type", sortable: true, body: (r) => r.typeText || "-" },
  {
    field: "expected",
    header: "Expected Result",
    sortable: true,
    className: "epp-qsp-wrap",
    style: { width: "16%" },
    body: (r) => r.expected || "-",
  },
  {
    field: "tech",
    header: "Technical Rows",
    sortable: true,
    className: "text-end",
    alignHeader: "right",
    style: { width: "120px" },
  },
  {
    field: "statusText",
    header: "Status",
    sortable: true,
    style: { width: "170px" },
    body: (r) => <Badge text={r.statusText} className={STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

/*
 * EPP > QA > Masters > QC Specification (old quality_specs.php): the quality specifications QC tables, interim tests
 * and item specs pick (Authorized ones only). Opens on an empty form that adds one; the picker opens one to change it
 * and its technical specification (label, unit, one-letter alias, sequence). The old page saved straight to
 * Authorized; now any change sets it Not Sent and Send For Authorization raises the "quality_spec" task.
 * Opened from that task (`task`, PROG_URL edit_quality_specs.php): read-only, Authorize / Reject on top.
 */
const EppQualitySpec = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getQualitySpec response | FAILED
  const [selected, setSelected] = useState(""); // code of the open spec, "" = new
  const [form, setForm] = useState(EMPTY);
  const [tech, setTech] = useState(EMPTY_TECH); // the technical row being added / changed
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // load | save | tech | delete | send
  const [view, setView] = useState("form"); // form | table

  const show = (res, keepForm = false) => {
    setData((p) => ({ ...p, ...res, list: res.list || p?.list || [] }));
    setSelected(res.spec ? res.spec.code : "");
    if (!keepForm) setForm(res.spec ? valuesOf(res.spec) : EMPTY);
  };

  useEffect(() => {
    let live = true;
    getQualitySpec(taskMode ? task.tranCode : "")
      .then((res) => {
        if (!live) return;
        const loaded = ok(res, "Unable to load the specifications.");
        setData(loaded);
        if (loaded.spec) {
          setSelected(loaded.spec.code);
          setForm(valuesOf(loaded.spec));
        }
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the specifications." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, [taskMode, task?.tranCode]);

  const list = data?.list || [];
  const record = selected ? data?.spec || null : null;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode);
  const rows = record ? data.tech || [] : [];

  const reset = () => {
    setSelected("");
    setForm(EMPTY);
    setTech(EMPTY_TECH);
    setErrors({});
    setData((p) => ({ ...p, spec: null, tech: [] }));
  };

  const open = async (code) => {
    if (busy) return;
    if (!code) return reset();
    setBusy("load");
    setErrors({});
    setTech(EMPTY_TECH);
    try {
      show(ok(await getQualitySpec(code), "Unable to load the specification."));
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the specification." });
    } finally {
      setBusy("");
    }
  };

  // Runs a save action; true when it went through (its response shown).
  const run = async (name, call, fallback, keepForm = true) => {
    setBusy(name);
    try {
      const res = await call();
      const saved = ok(res, fallback);
      notifySuccess(res.message);
      show(saved, keepForm);
      return true;
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      setBusy("");
    }
  };

  const setField = (name, value) => {
    const next = name === "code" ? (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") : value || "";
    setForm((p) => ({ ...p, [name]: next }));
    setErrors((p) => ({ ...p, [name]: "", send: "" }));
  };

  const setTechField = (name, value) => {
    let next = value || "";
    if (name === "seq") next = next.replace(/\D/g, "").slice(0, 2);
    if (name === "alias")
      next = next
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 1);
    setTech((p) => ({ ...p, [name]: next }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!record && !form.code) next.code = "Please enter the specification code.";
    if (!form.type) next.type = "Please select the specification type.";
    if (!form.descr.trim()) next.descr = "Please enter the description.";
    if (!form.expected.trim()) next.expected = "Please enter the expected result.";
    setErrors(next);
    if (Object.keys(next).length) return;
    await run(
      "save",
      () => saveQualitySpec({ ...form, code: record ? selected : form.code, isNew: !record }),
      "Unable to save.",
      false,
    );
  };

  const saveTech = async () => {
    const next = {};
    if (!tech.seq) next.seq = "Please enter the sequence.";
    if (!tech.label.trim()) next.label = "Please enter the label.";
    if (!tech.alias) next.alias = "Please enter the label alias.";
    else if (rows.some((r) => r.id !== tech.id && r.alias.toUpperCase() === tech.alias))
      next.alias = "This alias is already used in this specification.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (await run("tech", () => saveQualitySpecTech(selected, tech), "Unable to save the technical specification."))
      setTech(EMPTY_TECH);
  };

  const deleteTech = async (r) => {
    const yes = await confirmAction("Remove technical specification?", `${r.seq} - ${r.label}`);
    if (yes && (await run("delete", () => deleteQualitySpecTech(selected, r.id), "Unable to remove it.")))
      setTech((p) => (p.id === r.id ? EMPTY_TECH : p));
  };

  const send = async () => {
    if (JSON.stringify(form) !== JSON.stringify(valuesOf(record)))
      return setErrors({ send: "Please update the changes first, then send." });
    const yes = await confirmAction("Send for authorization?", `${record.code} - ${record.descr}`);
    if (yes) await run("send", () => sendQualitySpec(selected), "Unable to send for authorization.", false);
  };

  const openFromTable = (code) => {
    open(code);
    setView("form");
  };
  const toggleView = () => {
    if (busy) return;
    if (view === "table") reset();
    setView(view === "table" ? "form" : "table");
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? task.name || TITLE : screenName;
  const opts = data.options || FAILED.options;
  const sizes = data.sizes || {};
  const disabled = !editable || Boolean(busy);
  const canSend = editable && record && record.status !== "A" && !record.sent;

  const techColumns = [
    { field: "seq", header: "Sequence", className: "text-end", alignHeader: "right", style: { width: "100px" } },
    { field: "label", header: "Label" },
    { field: "unit", header: "Unit", style: { width: "90px" }, body: (r) => r.unit || "-" },
    {
      field: "alias",
      header: "Label Alias",
      className: "text-center",
      alignHeader: "center",
      style: { width: "110px" },
    },
  ];
  if (editable) {
    techColumns.push({
      field: "id",
      header: "Action",
      className: "text-center",
      style: { width: "110px" },
      body: (r) => (
        <div className="d-flex justify-content-center gap-1">
          <EditButton
            ariaLabel={`Change ${r.label}`}
            onClick={() => {
              setTech({ id: r.id, seq: r.seq, label: r.label, alias: r.alias, unit: r.unit });
              setErrors({});
            }}
            disabled={Boolean(busy)}
          />
          <DeleteButton ariaLabel={`Remove ${r.label}`} onClick={() => deleteTech(r)} disabled={Boolean(busy)} />
        </div>
      ),
    });
  }

  return (
    <>
      {busy && busy !== "save" && <SDLPageLoader />}
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || TITLE }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "QA" },
                  { text: entry?.menu.name || "Masters" },
                  { text: screenName },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            open(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All Specifications (${list.length})`
                : record
                  ? `${record.code} - ${record.descr}`
                  : "New Specification"}
              {view === "form" && record && (
                <Badge text={record.statusText} className={`ms-2 ${STATUS_BADGE[record.status] || "bg-secondary"}`} />
              )}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-ct-actions">
                <EppChangeLogButton
                  screen="quality_specs"
                  code={selected}
                  title={record ? `${record.code} - ${record.descr}` : ""}
                  disabled={data.failed}
                />
                <div className="epp-ct-picker">
                  <SDLReactSelect
                    value={selected}
                    options={list.map((r) => ({ value: r.code, label: `${r.code} - ${r.descr}` }))}
                    onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                    placeholder={`Specifications (${list.length})`}
                    isClearable={false}
                    isDisabled={Boolean(busy) || data.failed}
                  />
                </div>
                <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
              </div>
            )}
          </div>

          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={lastChangedFirst(list)}
              columns={COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={openFromTable}
              disabled={Boolean(busy)}
              view={!editable}
            />
          )}

          {view === "form" && (
            <>
              {record?.changedOn && (
                <div className="epp-ct-changed">
                  <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                  {record.changedBy && (
                    <>
                      {" "}
                      by <b>{record.changedBy}</b>
                    </>
                  )}
                </div>
              )}
              {record?.sent && !taskMode && (
                <div className="alert alert-warning py-2">
                  Sent for authorization. Any change takes the request back; send it again after.
                </div>
              )}
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  save();
                }}
              >
                <VendorGrid
                  fields={[
                    [
                      "code",
                      "Specification Code",
                      "formula",
                      null,
                      true,
                      "col-lg-3 col-md-6",
                      { disabled: Boolean(record) },
                    ],
                    [
                      "type",
                      "Specification Type",
                      "select",
                      withValue(opts.types, form.type),
                      true,
                      "col-lg-3 col-md-6",
                    ],
                    ["descr", "Description", "formula", null, true, "col-lg-6 col-md-12"],
                    ["expected", "Expected Result", "formula", null, true, "col-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={disabled}
                  sizes={sizes}
                  idPrefix="epp-qsp"
                />
                {errors.send && <div className="text-danger text-center small mt-3">{errors.send}</div>}
                {!taskMode && (
                  <div className="d-flex justify-content-center gap-2 mt-4">
                    {editable && (
                      <SaveButton
                        type="submit"
                        onClick={undefined}
                        isSubmitting={busy === "save"}
                        disabled={Boolean(busy)}
                      >
                        {record ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {canSend && (
                      <button type="button" className="btn btn-warning" onClick={send} disabled={Boolean(busy)}>
                        <i className="ti ti-send me-1" />
                        Send For Authorization
                      </button>
                    )}
                    <CancelButton onClick={reset} disabled={Boolean(busy)} />
                  </div>
                )}
              </form>

              {record && (
                <>
                  <EppRecordsTitle>Technical Specification ({rows.length})</EppRecordsTitle>
                  {editable && (
                    <form
                      noValidate
                      className="mb-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        saveTech();
                      }}
                    >
                      <div className="row g-3 align-items-end">
                        <div className="col-lg-10">
                          <VendorGrid
                            fields={[
                              ["seq", "Sequence", "number", null, true, "col-lg-2 col-md-3"],
                              ["label", "Label", "formula", null, true, "col-lg-5 col-md-9"],
                              ["unit", "Unit", "select", withValue(opts.units, tech.unit), false, "col-lg-3 col-md-6"],
                              ["alias", "Label Alias", "text", null, true, "col-lg-2 col-md-6"],
                            ]}
                            values={tech}
                            setField={setTechField}
                            errors={errors}
                            disabled={Boolean(busy)}
                            sizes={{ seq: sizes.seq, label: sizes.label, alias: sizes.alias }}
                            idPrefix="epp-qsp-tech"
                          />
                        </div>
                        <div className="col-lg-2 d-flex gap-2">
                          <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
                            <i className={`ti ${tech.id ? "ti-device-floppy" : "ti-plus"} me-1`} />
                            {tech.id ? "Update" : "Add"}
                          </button>
                          {tech.id && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => setTech(EMPTY_TECH)}
                              disabled={Boolean(busy)}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    </form>
                  )}
                  <SDLDataTable
                    data={rows}
                    columns={techColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ width: "100%" }}
                    emptyMessage="No technical specification added."
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppQualitySpec;
