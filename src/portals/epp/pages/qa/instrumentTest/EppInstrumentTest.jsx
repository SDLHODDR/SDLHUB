import { useEffect, useMemo, useRef, useState } from "react";
import Badge from "../../../../../shared/components/Badge";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  deleteInstrumentTest,
  getInstrumentTest,
  getInstrumentTests,
  getTestInstrument,
  saveInstrumentTest,
  sendInstrumentTest,
} from "../../../services/eppInstrumentTestService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../purchase/eppPurchase.css";
import "../qualitySpec/qualitySpec.css";

const TYPES = {
  C: { title: "Calibration Test", word: "calibration", icon: "ti-adjustments" },
  M: { title: "Maintenance Test", word: "maintenance", icon: "ti-tool" },
};
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };
const FAILED = { failed: true, list: [], instruments: [], sizes: {}, site: "" };

const emptyForm = (today = "") => ({ instrument: "", date: today, remarks: "", values: [] });

const COLUMNS = [
  { field: "date", header: "Date", sortable: true, sortField: "dateKey", style: { width: "120px" } },
  { field: "instrument", header: "Instrument", sortable: true },
  {
    field: "statusText",
    header: "Status",
    sortable: true,
    style: { width: "170px" },
    body: (r) => <Badge text={r.statusText} className={STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
  {
    field: "verifiedBy",
    header: "Verified By",
    sortable: true,
    body: (r) => r.verifiedBy || "-",
    style: { width: "17%" },
  },
];

/* "Due 19-Jan-2027", "Overdue since ...", "Never done" for an instrument. */
const dueText = (i) =>
  !i?.nextDue ? "Not done yet" : i.overdue ? `Overdue since ${i.nextDue}` : `Next due ${i.nextDue}`;

/*
 * EPP > QA > Maintenance > Calibration Test / Maintenance Test (type C / M; the old EPP has no page, only the Instrument
 * Test report): a test of a company instrument with a value for each of its parameters of the type. Save (Not Sent) ->
 * Send For Authorization (the "qc_instr_cal_test" / "qc_instr_maint_test" task) -> authorized from the task (Verified By)
 * or rejected back to Not Sent with the reason. Only instruments with parameters of the type are listed, each with when
 * its next test is due (the last authorized one + its frequency). Opens on an empty form; the picker opens a test of the
 * EPP year. Opened from the task (`task`), it shows the test with Authorize / Reject.
 */
const EppInstrumentTest = ({ entry, task, onTaskChange, type = "C" }) => {
  const kind = TYPES[type] || TYPES.C;
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getInstrumentTests response | FAILED
  const [test, setTest] = useState(null); // the open test, or null for a new one
  const [ins, setIns] = useState(null); // the form's instrument (with its parameters)
  const [form, setForm] = useState(emptyForm());
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | load | save | send | delete
  const [view, setView] = useState("form"); // form | table
  const seq = useRef(0);

  const show = (t, today) => {
    setTest(t || null);
    setIns(t ? t.instrument : null);
    setForm(
      t
        ? { instrument: t.instrument.id, date: t.date, remarks: t.remarks, values: t.values.map((v) => v.value) }
        : emptyForm(today),
    );
    setDirty(false);
    setErrors({});
  };

  const open = async (id, today = data?.today) => {
    const mine = ++seq.current;
    setErrors({});
    if (!id) {
      show(null, today);
      setBusy("");
      return;
    }
    setBusy("load");
    try {
      const res = ok(await getInstrumentTest(type, id), `Unable to load the ${kind.word} test.`);
      if (mine === seq.current) show(res.test);
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: kind.title, fallback: `Unable to load the ${kind.word} test.` });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  useEffect(() => {
    let live = true;
    getInstrumentTests(type)
      .then((res) => {
        if (!live) return;
        const d = ok(res, "Unable to load the instrument tests.");
        setData(d);
        if (taskMode) open(task.tranCode, d.today);
        else setForm(emptyForm(d.today));
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: kind.title, fallback: "Unable to load the instrument tests." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, taskMode, task?.tranCode]);

  const list = useMemo(() => data?.list || [], [data]);
  const options = useMemo(
    () => list.map((r) => ({ value: r.id, label: `${r.date} - ${r.instrument} (${r.statusText})` })),
    [list],
  );
  const insOptions = useMemo(
    () => (data?.instruments || []).map((i) => ({ value: i.value, label: `${i.label} · ${dueText(i)}` })),
    [data],
  );
  const sorted = useMemo(() => lastChangedFirst(list), [list]);
  const canEdit = Boolean(data?.canEdit && !data.failed && !taskMode);
  const editable = canEdit && (!test || test.status === "N");

  const pickInstrument = async (id) => {
    setErrors((p) => ({ ...p, instrument: "" }));
    if (!id) {
      setIns(null);
      setForm((p) => ({ ...p, instrument: "", values: [] }));
      return;
    }
    const mine = ++seq.current;
    setBusy("load");
    try {
      const res = ok(await getTestInstrument(type, id), "Unable to load the instrument.");
      if (mine !== seq.current) return;
      setIns(res.instrument);
      // Values typed for a parameter of the same name are kept.
      setForm((p) => {
        const before = Object.fromEntries((ins?.params || []).map((n, i) => [n.toUpperCase(), p.values[i] ?? ""]));
        return { ...p, instrument: id, values: res.instrument.params.map((n) => before[n.toUpperCase()] ?? "") };
      });
      setDirty(true);
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: kind.title, fallback: "Unable to load the instrument." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return;
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: next.list, instruments: next.instruments }));
      show(next.test, data?.today);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: kind.title, fallback });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
    setDirty(true);
  };
  const setValue = (i, value) => {
    setForm((p) => ({ ...p, values: p.values.map((v, j) => (j === i ? value : v)) }));
    setErrors((p) => ({ ...p, [`value.${i}`]: "" }));
    setDirty(true);
  };

  const save = () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.instrument || !ins) next.instrument = "Please select the instrument.";
    if (!form.date) next.date = "Please enter the test date.";
    else if (data.today && form.date > data.today) next.date = "The test date can't be after today.";
    (ins?.params || []).forEach((p, i) => {
      if (!String(form.values[i] ?? "").trim()) next[`value.${i}`] = `Please enter ${p}.`;
    });
    setErrors(next);
    const first = Object.values(next)[0];
    if (first) return notifyError(first);
    run(
      "save",
      () =>
        saveInstrumentTest(type, {
          id: test?.id || "",
          instrument: form.instrument,
          date: form.date,
          remarks: form.remarks,
          values: form.values,
          params: ins.params,
        }),
      `Unable to save the ${kind.word} test.`,
    );
  };

  const send = async () => {
    if (!test || busy) return;
    if (dirty) return notifyError("Please save the changes first.");
    if (!(await confirmAction("Send for authorization?", `${test.instrument.code} - ${test.instrument.descr}`))) return;
    run("send", () => sendInstrumentTest(type, test.id), `Unable to send the ${kind.word} test.`);
  };

  const remove = async () => {
    if (!test || busy) return;
    if (!(await confirmAction(`Delete ${kind.word} test?`, `${test.instrument.code} - ${test.instrument.descr}`)))
      return;
    run("delete", () => deleteInstrumentTest(type, test.id), `Unable to delete the ${kind.word} test.`);
  };

  const openFromTable = (id) => {
    open(id);
    setView("form");
  };
  const toggleView = () => {
    if (busy) return;
    if (view === "table") open("");
    setView(view === "table" ? "form" : "table");
  };

  if (data === null) return <SDLPageLoader />;
  const pageTitle = taskMode ? task.name || kind.title : entry?.screen.name || kind.title;
  const locked = !editable || Boolean(busy);
  const sizes = data.sizes || {};
  const params = ins?.params?.length ? ins.params : (test?.values || []).map((v) => v.name);
  const insOption = insOptions.find((o) => o.value === form.instrument);
  const insSelectOptions =
    !insOption && ins ? [{ value: ins.id, label: `${ins.code} - ${ins.descr}` }, ...insOptions] : insOptions;

  const valueColumns = [
    { field: "n", header: "#", className: "text-end", alignHeader: "right", style: { width: "60px" } },
    { field: "name", header: "Parameter", className: "epp-qsp-wrap", style: { width: "40%" } },
    {
      field: "value",
      header: "Value",
      className: "epp-qsp-wrap",
      body: (r) =>
        r.editable ? (
          <input
            type="text"
            className={`form-control${r.error ? " is-invalid" : ""}`}
            aria-label={r.name}
            value={r.value}
            maxLength={sizes.value || 100}
            disabled={r.locked}
            onChange={(e) => setValue(r.i, e.target.value)}
          />
        ) : (
          r.value || "-"
        ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: pageTitle }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "QA" },
                  { text: entry?.menu.name || "Maintenance" },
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
            open(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All ${kind.title}s (${list.length})`
                : test
                  ? `${test.instrument.code} - ${test.instrument.descr}`
                  : `New ${kind.title}`}
              {view === "form" && test && (
                <Badge text={test.statusText} className={`ms-2 ${STATUS_BADGE[test.status] || "bg-secondary"}`} />
              )}
              {data.site && <span className="text-muted fw-normal ms-2 small">Company {data.site}</span>}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-ct-actions">
                <div className="epp-ct-picker">
                  <SDLReactSelect
                    value={test?.id || ""}
                    options={options}
                    onChange={(next) => next && (next !== test?.id || view === "table") && openFromTable(next)}
                    placeholder={`Tests (${list.length})`}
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
              rows={sorted}
              columns={COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={openFromTable}
              disabled={Boolean(busy)}
              view={(r) => !data.canEdit || r.status !== "N"}
            />
          )}

          {view === "form" && (
            <>
              {busy && <SDLPageLoader />}
              {test?.rejected && (
                <div className="alert alert-danger py-2">
                  <i className="ti ti-arrow-back-up me-1" /> Sent back: <b>{test.rejected}</b>
                </div>
              )}
              {canEdit && !test && !insOptions.length && (
                <div className="alert alert-warning py-2">
                  No instrument of {data.site} has {kind.word} parameters yet. Add them on the Instrument page first.
                </div>
              )}

              <div className="row g-3">
                <div className="col-lg-6 col-md-12">
                  <label className="form-label">
                    Instrument <span className="text-danger">*</span>
                  </label>
                  <SDLReactSelect
                    hasError={Boolean(errors.instrument)}
                    value={form.instrument}
                    options={insSelectOptions}
                    onChange={(v) => v !== form.instrument && pickInstrument(v || "")}
                    isDisabled={locked}
                  />
                  {errors.instrument && <div className="text-danger small mt-1">{errors.instrument}</div>}
                </div>
                <div className="col-lg-3 col-md-6">
                  <VendorGrid
                    fields={[["date", "Test Date", "date", null, true, "col-12"]]}
                    values={form}
                    setField={setField}
                    errors={errors}
                    disabled={locked}
                    idPrefix="epp-its"
                  />
                </div>
              </div>

              {ins && (
                <div className="row g-2 mt-2 small">
                  {[
                    ["Make / Model", ins.make],
                    ["Frequency", ins.freq ? `${ins.freq} Days` : ""],
                    ["SOP Ref.", ins.sop],
                    ["Asset Ref.", ins.asset],
                    [`Last ${kind.word} (authorized)`, ins.lastDone || "None yet"],
                  ].map(([label, value]) => (
                    <div className="col-lg col-md-4 col-6" key={label}>
                      <div className="text-muted">{label}</div>
                      <div className="fw-semibold">{value || "-"}</div>
                    </div>
                  ))}
                  <div className="col-lg col-md-4 col-6">
                    <div className="text-muted">Next Due</div>
                    <div className={`fw-semibold${ins.overdue ? " text-danger" : ""}`}>
                      {ins.nextDue || "-"}
                      {ins.overdue && " (overdue)"}
                    </div>
                  </div>
                </div>
              )}

              {params.length > 0 && (
                <>
                  <div className="epp-enq-section mt-3">
                    <h6>
                      <i className={`ti ${kind.icon}`} /> {ins?.label || `${kind.title} Parameters`}
                      <span className="epp-mst-count">{params.length}</span>
                    </h6>
                  </div>
                  <SDLDataTable
                    data={params.map((name, i) => ({
                      i,
                      n: i + 1,
                      name,
                      // On the rows, so the table redraws them as they change.
                      value: form.values[i] ?? "",
                      error: Boolean(errors[`value.${i}`]),
                      editable,
                      locked,
                    }))}
                    columns={valueColumns}
                    dataKey="i"
                    paginator={false}
                    tableStyle={{ width: "100%" }}
                  />
                  {Object.entries(errors).find(([k, v]) => k.startsWith("value.") && v) && (
                    <div className="text-danger small mt-1">
                      {Object.entries(errors).find(([k, v]) => k.startsWith("value.") && v)[1]}
                    </div>
                  )}
                </>
              )}

              <div className="row g-3 mt-1">
                <div className="col-12">
                  <VendorGrid
                    fields={[["remarks", "Remarks", "formula", null, false, "col-12"]]}
                    values={form}
                    setField={setField}
                    errors={errors}
                    disabled={locked}
                    sizes={{ remarks: sizes.remarks || 100 }}
                    idPrefix="epp-its"
                  />
                </div>
              </div>

              {test && (
                <div className="text-muted small mt-3">
                  Checked by <b>{test.checkedBy || "-"}</b>
                  {test.changedOn && <> on {test.changedOn}</>}
                  {test.verifiedBy && (
                    <>
                      {" "}
                      · Verified by <b>{test.verifiedBy}</b>
                      {test.verifiedOn && <> on {test.verifiedOn}</>}
                    </>
                  )}
                </div>
              )}

              {!taskMode && (
                <div className="d-flex justify-content-center gap-2 mt-4">
                  {editable && (
                    <SaveButton onClick={save} isSubmitting={busy === "save"} disabled={Boolean(busy)}>
                      {test ? "Update" : "Save"}
                    </SaveButton>
                  )}
                  {editable && test && (
                    <button type="button" className="btn btn-warning" onClick={send} disabled={Boolean(busy)}>
                      <i className="ti ti-send me-1" />
                      {busy === "send" ? "Sending..." : "Send For Authorization"}
                    </button>
                  )}
                  {editable && test && (
                    <button type="button" className="btn btn-danger" onClick={remove} disabled={Boolean(busy)}>
                      <i className="ti ti-trash me-1" />
                      {busy === "delete" ? "Deleting..." : "Delete"}
                    </button>
                  )}
                  <CancelButton onClick={() => open("")} disabled={busy === "save" || busy === "send"} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppInstrumentTest;
