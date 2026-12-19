import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import {
  addItMasterQcTable,
  addItMasterSpec,
  deleteItMasterSpec,
  getItMaster,
  saveItMaster,
  sendItMaster,
} from "../../../services/eppItMasterService";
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

const TITLE = "Interim Test Master";
const EMPTY = { label: "", stage: "", dest: "", containerQty: "", sampleQty: "", unit: "", days: "", remarks: "" };
const valuesOf = (t) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, t[k] ?? ""]));
const expectedOf = (specs) => Object.fromEntries((specs || []).map((s) => [s.id, s.expected]));
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };
const FAILED = { failed: true, list: [], options: { stages: [], dests: [], units: [], qcTables: [] }, sizes: {} };
const decimals = (v) => {
  const [whole, ...rest] = v.replace(/[^\d.]/g, "").split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 3)}` : whole;
};

const number = (field, header, width = "110px") => ({
  field,
  header,
  sortable: true,
  sortFunction: (e) => [...e.data].sort((a, b) => e.order * (Number(a[field] || 0) - Number(b[field] || 0))),
  className: "text-end",
  alignHeader: "right",
  style: { width },
  body: (r) => r[field] || "-",
});
const COLUMNS = [
  { field: "label", header: "Request For", sortable: true, className: "fw-semibold" },
  { field: "stageText", header: "Stage", sortable: true },
  { field: "destText", header: "Domestic / Export", sortable: true, style: { width: "130px" } },
  number("containerQty", "Container Qty"),
  number("sampleQty", "Sample Qty"),
  { field: "unit", header: "Unit", sortable: true, style: { width: "70px" } },
  number("days", "Days", "80px"),
  number("specs", "Specifications", "120px"),
  {
    field: "statusText",
    header: "Status",
    sortable: true,
    style: { width: "170px" },
    body: (r) => <Badge text={r.statusText} className={STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

/*
 * EPP > Production > Masters > Interim Test Master (edit_intrm_test_mst.php; no page in the old code copies): the
 * interim test templates a BOM operation lists, copied into a work order's interim tests when it is issued. Opens on an
 * empty form that adds a template; the picker opens one to change it and its specifications (a QC table's, or one at a
 * time, each with the expected result). Any change sets it Not Sent; Send For Authorization raises the
 * "intrm_test_mst" task for the whole template. Opened from that task (`task`): read-only, Authorize / Reject on top.
 */
const EppItMaster = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getItMaster response | FAILED
  const [selected, setSelected] = useState(""); // id of the open template, "" = new
  const [form, setForm] = useState(EMPTY);
  const [expected, setExpected] = useState({}); // detId -> expected result as typed
  const [add, setAdd] = useState({ qcTable: "", specCode: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // load | save | qcTable | spec | delete | send
  const [view, setView] = useState("form"); // form | table

  // The response of a get / save with a template in it: shown in the form.
  const show = (res, keepTyped = false) => {
    setData((p) => ({ ...p, ...res, list: res.list || p?.list || [] }));
    setSelected(res.test ? res.test.id : "");
    if (!keepTyped) setForm(res.test ? valuesOf(res.test) : EMPTY);
    setExpected((p) => {
      const next = expectedOf(res.specs);
      if (keepTyped) Object.keys(next).forEach((k) => k in p && (next[k] = p[k]));
      return next;
    });
  };

  useEffect(() => {
    let live = true;
    getItMaster(taskMode ? task.tranCode : "")
      .then((res) => {
        if (!live) return;
        const loaded = ok(res, "Unable to load the interim tests.");
        setData(loaded);
        if (loaded.test) {
          setSelected(loaded.test.id);
          setForm(valuesOf(loaded.test));
          setExpected(expectedOf(loaded.specs));
        }
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the interim tests." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, [taskMode, task?.tranCode]);

  const list = data?.list || [];
  const record = selected ? data?.test || null : null;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode);
  const specs = record ? data.specs || [] : [];

  const reset = () => {
    setSelected("");
    setForm(EMPTY);
    setExpected({});
    setAdd({ qcTable: "", specCode: "" });
    setErrors({});
    setData((p) => ({ ...p, test: null, specs: [], specOpts: [] }));
  };

  const open = async (id) => {
    if (busy) return;
    if (!id) return reset();
    setBusy("load");
    setErrors({});
    setAdd({ qcTable: "", specCode: "" });
    try {
      show(ok(await getItMaster(id), "Unable to load the interim test."));
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the interim test." });
    } finally {
      setBusy("");
    }
  };

  // Runs a save action; true when it went through (its response shown).
  const run = async (name, call, fallback, keepTyped = true) => {
    setBusy(name);
    try {
      const res = await call();
      const saved = ok(res, fallback);
      notifySuccess(res.message);
      show(saved, keepTyped);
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
    let next = value || "";
    if (name === "containerQty" || name === "sampleQty") next = decimals(next);
    if (name === "days") next = next.replace(/\D/g, "").slice(0, 4);
    setForm((p) => ({ ...p, [name]: next }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.label.trim()) next.label = "Please enter Request For.";
    if (!form.stage) next.stage = "Please select the stage.";
    if (!form.dest) next.dest = "Please select Domestic or Export.";
    if (!form.containerQty) next.containerQty = "Please enter the container quantity.";
    if (!form.sampleQty || Number(form.sampleQty) <= 0) next.sampleQty = "Please enter the sample quantity.";
    if (!form.unit) next.unit = "Please select the sample unit.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const changed = Object.fromEntries(
      specs.filter((s) => (expected[s.id] ?? "") !== s.expected).map((s) => [s.id, expected[s.id] ?? ""]),
    );
    await run("save", () => saveItMaster({ ...form, id: selected, expected: changed }), "Unable to save.", false);
  };

  const addQcTable = async () => {
    if (!add.qcTable) return setErrors({ qcTable: "Please select the QC table." });
    if (await run("qcTable", () => addItMasterQcTable(selected, add.qcTable), "Unable to add the QC table."))
      setAdd((p) => ({ ...p, qcTable: "" }));
  };

  const addSpec = async () => {
    if (!add.specCode) return setErrors({ specCode: "Please select the specification." });
    if (await run("spec", () => addItMasterSpec(selected, add.specCode), "Unable to add the specification."))
      setAdd((p) => ({ ...p, specCode: "" }));
  };

  const deleteSpec = async (s) => {
    const yes = await confirmAction("Remove specification?", `${s.specCode}${s.descr ? ` - ${s.descr}` : ""}`);
    if (yes) await run("delete", () => deleteItMasterSpec(selected, s.id), "Unable to remove the specification.");
  };

  const send = async () => {
    const dirty =
      JSON.stringify(form) !== JSON.stringify(valuesOf(record)) ||
      specs.some((s) => (expected[s.id] ?? "") !== s.expected);
    if (dirty) return setErrors({ send: "Please update the changes first, then send." });
    const yes = await confirmAction("Send for authorization?", record.label);
    if (yes) await run("send", () => sendItMaster(selected), "Unable to send for authorization.", false);
  };

  const openFromTable = (id) => {
    open(id);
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
  const disabled = !editable || Boolean(busy);
  const canSend = editable && record && record.status !== "A" && !record.sent;

  const specColumns = [
    { field: "specCode", header: "Specification", body: (r) => `${r.specCode}${r.descr ? ` - ${r.descr}` : ""}` },
    {
      field: "expected",
      header: "Expected Result",
      style: { width: "45%" },
      body: (r) =>
        editable ? (
          <input
            type="text"
            className="form-control"
            aria-label={`Expected result of ${r.specCode}`}
            value={r.typed}
            maxLength={data.sizes?.expected || undefined}
            disabled={Boolean(busy)}
            onChange={(e) => {
              setExpected((p) => ({ ...p, [r.id]: e.target.value }));
              setErrors((p) => ({ ...p, expected: "", send: "" }));
            }}
          />
        ) : (
          r.expected || "-"
        ),
    },
  ];
  if (editable) {
    specColumns.push({
      field: "id",
      header: "",
      className: "text-center",
      style: { width: "70px" },
      body: (r) => (
        <DeleteButton ariaLabel={`Remove ${r.specCode}`} onClick={() => deleteSpec(r)} disabled={Boolean(busy)} />
      ),
    });
  }

  const adder = (name, label, options, onAdd) => (
    <div className="col-lg-5 col-md-6">
      <label className="form-label">{label}</label>
      <div className="d-flex gap-2">
        <div className="flex-grow-1">
          <SDLReactSelect
            hasError={Boolean(errors[name])}
            value={add[name]}
            options={options}
            onChange={(v) => {
              setAdd((p) => ({ ...p, [name]: v || "" }));
              setErrors((p) => ({ ...p, [name]: "" }));
            }}
            isDisabled={Boolean(busy)}
          />
        </div>
        <button type="button" className="btn btn-primary" onClick={onAdd} disabled={Boolean(busy)}>
          <i className="ti ti-plus me-1" />
          {busy === (name === "qcTable" ? "qcTable" : "spec") ? "Adding..." : "Add"}
        </button>
      </div>
      {errors[name] && <div className="text-danger small mt-1">{errors[name]}</div>}
    </div>
  );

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
                  { text: entry?.module.name || "Production" },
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
              {view === "table" ? `All Interim Tests (${list.length})` : record ? record.label : "New Interim Test"}
              {view === "form" && record && (
                <Badge text={record.statusText} className={`ms-2 ${STATUS_BADGE[record.status] || "bg-secondary"}`} />
              )}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-ct-actions">
                <EppChangeLogButton
                  screen="intrm_test_mst"
                  code={selected}
                  title={record?.label || ""}
                  disabled={data.failed}
                />
                <div className="epp-ct-picker">
                  <SDLReactSelect
                    value={selected}
                    options={list.map((r) => ({ value: r.id, label: r.label }))}
                    onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                    placeholder={`Interim Tests (${list.length})`}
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
                    ["label", "Request For", "text", null, true, "col-lg-6 col-md-6"],
                    ["stage", "Stage", "select", withValue(opts.stages, form.stage), true, "col-lg-3 col-md-6"],
                    ["dest", "Domestic / Export", "select", opts.dests, true, "col-lg-3 col-md-6"],
                    ["containerQty", "Container Qty", "number", null, true, "col-lg-3 col-md-6"],
                    ["sampleQty", "Sample Qty", "number", null, true, "col-lg-3 col-md-6"],
                    ["unit", "Sample Unit", "select", withValue(opts.units, form.unit), true, "col-lg-3 col-md-6"],
                    ["days", "No. of Days", "number", null, false, "col-lg-3 col-md-6"],
                    ["remarks", "Remarks", "formula", null, false, "col-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={disabled}
                  sizes={data.sizes}
                  idPrefix="epp-itm"
                />

                {record && (
                  <>
                    <EppRecordsTitle>Specifications ({specs.length})</EppRecordsTitle>
                    {editable && (
                      <div className="row g-3 mb-3 align-items-end">
                        {adder("qcTable", "QC Table", opts.qcTables, addQcTable)}
                        {adder("specCode", "Specification", data.specOpts || [], addSpec)}
                      </div>
                    )}
                    {errors.expected && <div className="text-danger small mb-2">{errors.expected}</div>}
                    <SDLDataTable
                      data={specs.map((s) => ({ ...s, typed: expected[s.id] ?? "" }))}
                      columns={specColumns}
                      dataKey="id"
                      paginator={false}
                      tableStyle={{ width: "100%" }}
                      emptyMessage="No specifications added."
                    />
                  </>
                )}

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
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppItMaster;
