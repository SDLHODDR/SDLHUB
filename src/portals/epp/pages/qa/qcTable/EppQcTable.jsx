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
  addQcTableSpec,
  deleteQcTableSpec,
  getQcTable,
  saveQcTable,
  sendQcTable,
} from "../../../services/eppQcTableService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../qualitySpec/qualitySpec.css";

const TITLE = "QC Table";
const EMPTY = { code: "", descr: "", expiry: "" };
const EMPTY_ADD = { specCode: "", specExpected: "" };
const valuesOf = (t) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, t[k] ?? ""]));
const expectedOf = (specs) => Object.fromEntries((specs || []).map((s) => [s.specCode, s.expected]));
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };
const FAILED = { failed: true, list: [], sizes: {} };

const COLUMNS = [
  { field: "code", header: "QC Code", sortable: true, className: "fw-semibold", style: { width: "100px" } },
  { field: "descr", header: "Table Description", sortable: true },
  {
    field: "expiry",
    header: "Expiry Date",
    sortable: true,
    style: { width: "140px" },
    body: (r) => (
      <span className={r.expired ? "text-danger" : ""} title={r.expired ? "Expired" : undefined}>
        {r.expiryText || "-"}
      </span>
    ),
  },
  {
    field: "specs",
    header: "Specifications",
    sortable: true,
    className: "text-end",
    alignHeader: "right",
    style: { width: "130px" },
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
 * EPP > QA > Masters > QC Table (old qc_table.php): a named set of quality specifications with their expected
 * results, that interim tests and item specs add in one go (Authorized tables only). Opens on an empty form that adds
 * one; the picker opens one to change it and its specifications (an Authorized spec, once each; the expected result
 * starts as the spec's own). The old page saved straight to Authorized; now any change sets it Not Sent and
 * Send For Authorization raises the "qc_table" task. Opened from that task (`task`, PROG_URL edit_qc_table.php):
 * read-only, Authorize / Reject on top.
 */
const EppQcTable = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getQcTable response | FAILED
  const [selected, setSelected] = useState(""); // code of the open table, "" = new
  const [form, setForm] = useState(EMPTY);
  const [expected, setExpected] = useState({}); // specCode -> expected result as typed
  const [add, setAdd] = useState(EMPTY_ADD);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // load | save | spec | delete | send
  const [view, setView] = useState("form"); // form | table

  // A get / save response with a table in it: shown in the form (keepTyped: unsaved edits stay).
  const show = (res, keepTyped = false) => {
    setData((p) => ({ ...p, ...res, list: res.list || p?.list || [] }));
    setSelected(res.table ? res.table.code : "");
    if (!keepTyped) setForm(res.table ? valuesOf(res.table) : EMPTY);
    setExpected((p) => {
      const next = expectedOf(res.specs);
      if (keepTyped) Object.keys(next).forEach((k) => k in p && (next[k] = p[k]));
      return next;
    });
  };

  useEffect(() => {
    let live = true;
    getQcTable(taskMode ? task.tranCode : "")
      .then((res) => {
        if (!live) return;
        const loaded = ok(res, "Unable to load the QC tables.");
        setData(loaded);
        if (loaded.table) {
          setSelected(loaded.table.code);
          setForm(valuesOf(loaded.table));
          setExpected(expectedOf(loaded.specs));
        }
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the QC tables." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, [taskMode, task?.tranCode]);

  const list = data?.list || [];
  const record = selected ? data?.table || null : null;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode);
  const specs = record ? data.specs || [] : [];

  const reset = () => {
    setSelected("");
    setForm(EMPTY);
    setExpected({});
    setAdd(EMPTY_ADD);
    setErrors({});
    setData((p) => ({ ...p, table: null, specs: [], specOpts: [] }));
  };

  const open = async (code) => {
    if (busy) return;
    if (!code) return reset();
    setBusy("load");
    setErrors({});
    setAdd(EMPTY_ADD);
    try {
      show(ok(await getQcTable(code), "Unable to load the QC table."));
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the QC table." });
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
    const next = name === "code" ? (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "") : value || "";
    setForm((p) => ({ ...p, [name]: next }));
    setErrors((p) => ({ ...p, [name]: "", send: "" }));
  };

  const save = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!record && !form.code) next.code = "Please enter the QC code.";
    if (!form.descr.trim()) next.descr = "Please enter the table description.";
    if (!form.expiry) next.expiry = "Please select the expiry date.";
    const blank = specs.find((s) => !(expected[s.specCode] ?? "").trim());
    if (blank) next.expected = `Please enter the expected result of ${blank.specCode}.`;
    setErrors(next);
    if (Object.keys(next).length) return;
    const changed = Object.fromEntries(
      specs
        .filter((s) => (expected[s.specCode] ?? "") !== s.expected)
        .map((s) => [s.specCode, expected[s.specCode] ?? ""]),
    );
    await run(
      "save",
      () => saveQcTable({ ...form, code: record ? selected : form.code, isNew: !record, expected: changed }),
      "Unable to save.",
      false,
    );
  };

  const addSpec = async () => {
    const next = {};
    if (!add.specCode) next.specCode = "Please select the specification.";
    if (!add.specExpected.trim()) next.specExpected = "Please enter the expected result.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (
      await run(
        "spec",
        () => addQcTableSpec(selected, add.specCode, add.specExpected),
        "Unable to add the specification.",
      )
    )
      setAdd(EMPTY_ADD);
  };

  const deleteSpec = async (s) => {
    const yes = await confirmAction("Remove specification?", `${s.specCode}${s.descr ? ` - ${s.descr}` : ""}`);
    if (yes) await run("delete", () => deleteQcTableSpec(selected, s.specCode), "Unable to remove the specification.");
  };

  const send = async () => {
    const dirty =
      JSON.stringify(form) !== JSON.stringify(valuesOf(record)) ||
      specs.some((s) => (expected[s.specCode] ?? "") !== s.expected);
    if (dirty) return setErrors({ send: "Please update the changes first, then send." });
    const yes = await confirmAction("Send for authorization?", `${record.code} - ${record.descr}`);
    if (yes) await run("send", () => sendQcTable(selected), "Unable to send for authorization.", false);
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
  const sizes = data.sizes || {};
  const disabled = !editable || Boolean(busy);
  const canSend = editable && record && record.status !== "A" && !record.sent;

  const specColumns = [
    { field: "specCode", header: "Specification", body: (r) => `${r.specCode}${r.descr ? ` - ${r.descr}` : ""}` },
    {
      field: "expected",
      header: "Expected Result",
      className: "epp-qsp-wrap",
      style: { width: "50%" },
      body: (r) =>
        editable ? (
          <input
            type="text"
            className="form-control"
            aria-label={`Expected result of ${r.specCode}`}
            value={r.typed}
            maxLength={sizes.expected || undefined}
            disabled={Boolean(busy)}
            onChange={(e) => {
              setExpected((p) => ({ ...p, [r.specCode]: e.target.value }));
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
      field: "specCode",
      header: "Action",
      className: "text-center",
      style: { width: "80px" },
      body: (r) => (
        <DeleteButton ariaLabel={`Remove ${r.specCode}`} onClick={() => deleteSpec(r)} disabled={Boolean(busy)} />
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
                ? `All QC Tables (${list.length})`
                : record
                  ? `${record.code} - ${record.descr}`
                  : "New QC Table"}
              {view === "form" && record && (
                <Badge text={record.statusText} className={`ms-2 ${STATUS_BADGE[record.status] || "bg-secondary"}`} />
              )}
              {view === "form" && record?.expired && <Badge text="Expired" className="ms-2 bg-danger" />}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-ct-actions">
                <EppChangeLogButton
                  screen="qc_table"
                  code={selected}
                  title={record ? `${record.code} - ${record.descr}` : ""}
                  disabled={data.failed}
                />
                <div className="epp-ct-picker">
                  <SDLReactSelect
                    value={selected}
                    options={list.map((r) => ({ value: r.code, label: `${r.code} - ${r.descr}` }))}
                    onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                    placeholder={`QC Tables (${list.length})`}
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
                    ["code", "QC Code", "formula", null, true, "col-lg-3 col-md-6", { disabled: Boolean(record) }],
                    ["descr", "Table Description", "formula", null, true, "col-lg-6 col-md-6"],
                    ["expiry", "Expiry Date", "date", null, true, "col-lg-3 col-md-6"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={disabled}
                  sizes={sizes}
                  idPrefix="epp-qct"
                />

                {record && (
                  <>
                    <EppRecordsTitle>Specifications ({specs.length})</EppRecordsTitle>
                    {editable && (
                      <div className="row g-3 mb-3 align-items-start">
                        <div className="col-lg-5 col-md-6">
                          <label className="form-label">
                            Specification <span className="text-danger">*</span>
                          </label>
                          <SDLReactSelect
                            hasError={Boolean(errors.specCode)}
                            value={add.specCode}
                            options={data.specOpts || []}
                            onChange={(v) => {
                              const opt = (data.specOpts || []).find((o) => o.value === v);
                              setAdd({ specCode: v || "", specExpected: opt?.expected || "" });
                              setErrors((p) => ({ ...p, specCode: "", specExpected: "" }));
                            }}
                            isDisabled={Boolean(busy)}
                          />
                          {errors.specCode && <div className="text-danger small mt-1">{errors.specCode}</div>}
                        </div>
                        <div className="col-lg-5 col-md-6">
                          <label className="form-label" htmlFor="epp-qct-add-expected">
                            Expected Result <span className="text-danger">*</span>
                          </label>
                          <input
                            id="epp-qct-add-expected"
                            type="text"
                            className={`form-control${errors.specExpected ? " is-invalid" : ""}`}
                            value={add.specExpected}
                            maxLength={sizes.expected || undefined}
                            disabled={Boolean(busy)}
                            onChange={(e) => {
                              setAdd((p) => ({ ...p, specExpected: e.target.value }));
                              setErrors((p) => ({ ...p, specExpected: "" }));
                            }}
                          />
                          {errors.specExpected && <div className="text-danger small mt-1">{errors.specExpected}</div>}
                        </div>
                        <div className="col-lg-2 col-md-12">
                          <label className="form-label d-none d-lg-block">&nbsp;</label>
                          <div>
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={addSpec}
                              disabled={Boolean(busy)}
                            >
                              <i className="ti ti-plus me-1" />
                              {busy === "spec" ? "Adding..." : "Add"}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                    {errors.expected && <div className="text-danger small mb-2">{errors.expected}</div>}
                    <SDLDataTable
                      data={specs.map((s) => ({ ...s, typed: expected[s.specCode] ?? "" }))}
                      columns={specColumns}
                      dataKey="specCode"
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

export default EppQcTable;
