import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  addInterimQcTable,
  addInterimSpec,
  deleteInterimSpec,
  getInterimTest,
  saveInterimResults,
  saveInterimTest,
  sendInterimResults,
  sendInterimTest,
} from "../../../services/eppInterimTestService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import ItListView from "./ItListView";
import ItSpecs from "./ItSpecs";
import { EMPTY_IT, IT_STATUS_BADGE, itErrors, resultErrors } from "./interimTestUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Interim Test";
const FAILED = {
  failed: true,
  orders: [],
  stages: [],
  units: [],
  dests: [],
  qcTables: [],
  tests: [],
  test: null,
  specs: [],
};

const formOf = (t, newDate = "") =>
  t
    ? {
        workOrder: t.workOrder,
        requestFor: t.requestFor,
        date: t.date,
        stage: t.stage,
        dest: t.dest,
        containerQty: t.containerQty,
        sampleQty: t.sampleQty,
        unit: t.unit,
        sampleDate: t.sampleDate,
      }
    : { ...EMPTY_IT, date: newDate };

const resultsOf = (specs) => Object.fromEntries((specs || []).map((s) => [s.id, s.actual || ""]));

/* A saved value missing from a list (e.g. a work order no longer released) stays selectable. */
const withCurrent = (options, value, label) =>
  value && !(options || []).some((o) => o.value === value)
    ? [{ value, label: label || value }, ...(options || [])]
    : options || [];

/*
 * EPP > Production > Transaction > Interim Test (old intrm_test.php): a work order's sample sent to QC at a stage.
 * Production fills the request (work order, request for, date, stage, domestic / export, container and sample quantity, sample
 * unit and date): Save, then Send to QC. QC enters the AR number and the actual result per specification (and may add a QC
 * table's specifications, one more specification, or remove one): Save, then Send For Authorization. The picker opens an
 * earlier one of the year, the toggle beside it swaps the form for a month's list. Cancel goes back to an empty form.
 * Opened from a task (`task`): "intrm_test_release" works on the request, "intrm_test" on the results, "intrm_test_conf" shows
 * it with Authorize / Reject (rejecting sends it back to QC).
 */
const EppInterimTest = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getInterimTest response | { failed }
  const [form, setForm] = useState(EMPTY_IT);
  const [arNo, setArNo] = useState("");
  const [results, setResults] = useState({}); // { detId: actual result }
  const [add, setAdd] = useState({ qcTable: "", specCode: "" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | save | send | saveRes | sendRes | qcTable | spec | delete
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  // keepTyped: results typed but not saved stay (after adding or removing a specification).
  const show = (res, keepTyped = false) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(formOf(res.test, res.newDate ?? data?.newDate));
    setArNo((prev) => (keepTyped ? prev : res.test?.arNo || ""));
    setResults((prev) => {
      const next = resultsOf(res.specs);
      if (keepTyped) for (const k of Object.keys(next)) if (k in prev) next[k] = prev[k];
      return next;
    });
    setAdd({ qcTable: "", specCode: "" });
    setErrors({});
  };

  const fail = (error) => {
    handleError(error, { context: TITLE, fallback: "Unable to load the interim test." });
    setData((prev) => prev || FAILED);
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getInterimTest(id, taskMode), "Unable to load the interim test.");
      if (mine !== seq.current) return;
      show(res);
      setView("form");
    } catch (error) {
      if (mine === seq.current && !error?.cancelled) fail(error);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getInterimTest(taskMode ? task.tranCode : "", taskMode)
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the interim test.")))
      .catch((error) => mine === seq.current && !error?.cancelled && fail(error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const test = data?.test || null;
  const can = data?.can || "";
  const editRequest = can === "request" && (!taskMode || task.group === "intrm_test_release");
  const editResults = can === "results" && (!taskMode || task.group === "intrm_test");
  const deciding = Boolean(taskMode && task.group === "intrm_test_conf");

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, test: null, can: p.canEdit ? "request" : "", specs: [], specOpts: [] }));
    setForm(formOf(null, data?.newDate));
    setArNo("");
    setResults({});
    setAdd({ qcTable: "", specCode: "" });
    setErrors({});
    setBusy("");
    setView("form");
  };

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine === seq.current) return { next, message: res.message };
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return null;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
    } finally {
      if (mine === seq.current) setBusy("");
    }
    return null;
  };

  const after = (done, top = false) => {
    if (!done) return false;
    notifySuccess(done.message);
    if (top) window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  };

  /* ---------- the request (Production) ---------- */
  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const payload = () => ({
    id: test?.id || "",
    ...form,
    containerQty: String(form.containerQty).trim(),
    sampleQty: String(form.sampleQty).trim(),
  });

  const saveRequest = async () => {
    const next = itErrors(form, data);
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    const done = await run("save", () => saveInterimTest(payload()), "Unable to save the interim test.");
    if (!after(done, true)) return;
    if (test || taskMode) show(done.next);
    else load(done.next.test.id); // with the new one in the picker
  };

  const sendRequest = async () => {
    const next = itErrors(form, data);
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    const yes = await confirmAction("Send to QC?", `${test.workOrder} - ${form.requestFor}`);
    if (!yes) return;
    const done = await run("send", () => sendInterimTest(payload()), "Unable to send the interim test.");
    if (after(done, true)) show(done.next);
  };

  /* ---------- the results (QC) ---------- */
  const saveResults = async () => {
    if (busy) return;
    setErrors({});
    const done = await run("saveRes", () => saveInterimResults(test.id, arNo, results), "Unable to save the results.");
    if (after(done)) show(done.next);
  };

  const sendResults = async () => {
    const next = resultErrors(arNo, data.specs || [], results);
    setErrors(next);
    if (Object.keys(next).length) {
      notifyError(next.arNo || next.results);
      return;
    }
    if (busy) return;
    const yes = await confirmAction("Send for authorization?", `${test.workOrder} - ${test.requestFor}`);
    if (!yes) return;
    const done = await run(
      "sendRes",
      () => sendInterimResults(test.id, arNo, results),
      "Unable to send for authorization.",
    );
    if (after(done, true)) show(done.next);
  };

  const addQcTable = async () => {
    if (!add.qcTable) {
      setErrors({ qcTable: "Please select the QC table." });
      return;
    }
    const done = await run("qcTable", () => addInterimQcTable(test.id, add.qcTable), "Unable to add the QC table.");
    if (after(done)) show(done.next, true);
  };

  const addSpec = async () => {
    if (!add.specCode) {
      setErrors({ specCode: "Please select the specification." });
      return;
    }
    const done = await run("spec", () => addInterimSpec(test.id, add.specCode), "Unable to add the specification.");
    if (after(done)) show(done.next, true);
  };

  const deleteSpec = async (s) => {
    const yes = await confirmAction("Remove specification?", `${s.specCode}${s.descr ? ` - ${s.descr}` : ""}`);
    if (!yes) return;
    const done = await run("delete", () => deleteInterimSpec(test.id, s.id), "Unable to remove the specification.");
    if (after(done)) show(done.next, true);
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? task.name || TITLE : screenName;
  const specs = data.specs || [];
  const sizes = data.sizes || {};
  const disabled = !editRequest || Boolean(busy);
  const showResults = test && test.status !== "N";

  const requestForm = (
    <form
      className="epp-vnd-inline-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (editRequest) saveRequest();
      }}
    >
      <VendorGrid
        fields={[
          [
            "workOrder",
            "Work Order",
            "select",
            withCurrent(data.orders, test?.workOrder, test?.orderLabel),
            true,
            "col-lg-6 col-md-12",
          ],
          ["requestFor", "Request For", "text", null, true, "col-lg-6 col-md-12"],
          ["date", "Date", "date", null, true, "col-lg-3 col-md-6"],
          [
            "stage",
            "Stage",
            "select",
            withCurrent(data.stages, test?.stage, test?.stageText),
            true,
            "col-lg-3 col-md-6",
          ],
          ["dest", "Domestic/Export", "select", withCurrent(data.dests, test?.dest), true, "col-lg-3 col-md-6"],
          ["containerQty", "Container Quantity", "number", null, true, "col-lg-3 col-md-6"],
          ["sampleQty", "Sample Quantity", "number", null, true, "col-lg-3 col-md-6"],
          ["unit", "Sample Unit", "select", withCurrent(data.units, test?.unit), true, "col-lg-3 col-md-6"],
          ["sampleDate", "Sample Date", "date", null, true, "col-lg-3 col-md-6"],
        ]}
        values={form}
        setField={setField}
        errors={errors}
        disabled={disabled}
        sizes={{ requestFor: sizes.requestFor, containerQty: 15, sampleQty: 15 }}
        idPrefix="epp-it"
      />
      {(editRequest || !taskMode) && (
        <div className="epp-vnd-form-actions">
          {editRequest && <SaveButton type="submit" isSubmitting={busy === "save"} disabled={Boolean(busy)} />}
          {!taskMode && <CancelButton onClick={startNew} disabled={busy === "save" || busy === "send"} />}
        </div>
      )}
    </form>
  );

  const resultsPart = showResults && (
    <>
      <div className="epp-enq-section">
        <h6>
          <i className="ti ti-flask" /> Specification
          <span className="epp-mst-count">{specs.length}</span>
        </h6>
      </div>
      <VendorGrid
        fields={[["arNo", "AR No", "text", null, true, "col-lg-3 col-md-6"]]}
        values={{ arNo: editResults ? arNo : test.arNo || "" }}
        setField={(_, value) => {
          setArNo(value || "");
          setErrors((p) => ({ ...p, arNo: "" }));
        }}
        errors={errors}
        disabled={!editResults || Boolean(busy)}
        sizes={{ arNo: sizes.arNo }}
        idPrefix="epp-it"
      />
      {editResults && (
        <div className="row g-3 mt-0 align-items-end">
          <div className="col-lg-4 col-md-6">
            <label className="form-label">QC Table</label>
            <div className="d-flex gap-2">
              <div className="flex-grow-1">
                <SDLReactSelect
                  hasError={Boolean(errors.qcTable)}
                  value={add.qcTable}
                  options={data.qcTables || []}
                  onChange={(v) => {
                    setAdd((p) => ({ ...p, qcTable: v || "" }));
                    setErrors((p) => ({ ...p, qcTable: "" }));
                  }}
                  isDisabled={Boolean(busy)}
                />
              </div>
              <button type="button" className="btn btn-primary" onClick={addQcTable} disabled={Boolean(busy)}>
                <i className="ti ti-plus me-1" />
                {busy === "qcTable" ? "Adding..." : "Add"}
              </button>
            </div>
            {errors.qcTable && <div className="text-danger small mt-1">{errors.qcTable}</div>}
          </div>
          <div className="col-lg-4 col-md-6">
            <label className="form-label">Specification</label>
            <div className="d-flex gap-2">
              <div className="flex-grow-1">
                <SDLReactSelect
                  hasError={Boolean(errors.specCode)}
                  value={add.specCode}
                  options={data.specOpts || []}
                  onChange={(v) => {
                    setAdd((p) => ({ ...p, specCode: v || "" }));
                    setErrors((p) => ({ ...p, specCode: "" }));
                  }}
                  isDisabled={Boolean(busy)}
                />
              </div>
              <button type="button" className="btn btn-primary" onClick={addSpec} disabled={Boolean(busy)}>
                <i className="ti ti-plus me-1" />
                {busy === "spec" ? "Adding..." : "Add"}
              </button>
            </div>
            {errors.specCode && <div className="text-danger small mt-1">{errors.specCode}</div>}
          </div>
        </div>
      )}
      <div className="mt-3">
        {errors.results && <div className="text-danger small mb-2">{errors.results}</div>}
        <ItSpecs
          specs={specs}
          results={results}
          onResult={(detId, value) => {
            setResults((p) => ({ ...p, [detId]: value }));
            setErrors((p) => ({ ...p, results: "" }));
          }}
          onDelete={deleteSpec}
          editable={editResults}
          disabled={Boolean(busy)}
          maxLength={sizes.result}
        />
      </div>
      {editResults && (
        <div className="epp-vnd-form-actions">
          <SaveButton onClick={saveResults} isSubmitting={busy === "saveRes"} disabled={Boolean(busy)} />
          <button type="button" className="btn btn-warning" onClick={sendResults} disabled={Boolean(busy)}>
            <i className="ti ti-send me-1" />
            Send For Authorization
          </button>
        </div>
      )}
    </>
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{deciding ? `Authorize ${pageTitle}` : pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || TITLE }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Production" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {deciding && (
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
            <h5 className="epp-mst-title">{taskMode ? `${TITLE} Details` : screenName}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={test?.id || ""}
                    options={data.tests || []}
                    onChange={(next) => next && next !== test?.id && load(next)}
                    placeholder={`Interim Tests (${(data.tests || []).length})`}
                    isClearable={false}
                    isDisabled={data.failed || loading || Boolean(busy)}
                  />
                </div>
                <EppViewToggle
                  view={view === "list" ? "table" : "form"}
                  onToggle={() => (view === "list" ? startNew() : setView("list"))}
                  disabled={data.failed || loading || Boolean(busy)}
                />
              </div>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" && !taskMode ? (
            <ItListView onOpen={(id) => load(id)} />
          ) : (
            <>
              {busy && <SDLPageLoader />}
              {test && (
                <div className="epp-enq-info">
                  {test.itemName && (
                    <span>
                      Item <b>{test.itemName}</b>
                    </span>
                  )}
                  <Badge text={test.statusText} className={IT_STATUS_BADGE[test.status] || "bg-secondary"} />
                </div>
              )}
              {taskMode && task.remarks && task.status === "O" && (
                <div className="alert alert-warning py-2">
                  <b>Rejected:</b> {task.remarks}
                </div>
              )}
              {requestForm}
              {editRequest && test && (
                <div className="epp-vnd-form-actions">
                  <button type="button" className="btn btn-warning" onClick={sendRequest} disabled={Boolean(busy)}>
                    <i className="ti ti-send me-1" />
                    Send to QC
                  </button>
                </div>
              )}
              {resultsPart}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppInterimTest;
