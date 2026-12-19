import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  getQcOrder,
  printQcCoa,
  saveQcOrder,
  saveQcOrderRemark,
  sendQcOrder,
} from "../../../services/eppQcOrderService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import QcoListView from "./QcoListView";
import QcoDocsModal from "./QcoDocsModal";
import QcoInterimModal from "./QcoInterimModal";
import { QCO_STATUS_BADGE, failedQty, qcoErrors } from "./qcOrderUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "../qualitySpec/qualitySpec.css";

const TITLE = "QC Order";
const FAILED = { failed: true, orders: [], order: null, specs: [], docs: [], interim: [] };
const EMPTY = { relDate: "", lotNo: "", remarks: "", sampleQty: "", retQty: "", passedQty: "" };

const formOf = (o, today = "") =>
  o
    ? {
        relDate: o.relDate || (o.status === "C" ? "" : today),
        lotNo: o.lotNo,
        remarks: o.remarks,
        sampleQty: o.sampleQty,
        retQty: o.retQty,
        passedQty: o.passedQty,
      }
    : EMPTY;

const resultsOf = (specs) => Object.fromEntries((specs || []).map((s) => [s.specCode, s.actual || ""]));

/* A label and its value, read-only. */
const Info = ({ label, value, col = "col-lg-3 col-md-6" }) => (
  <div className={col}>
    <div className="text-muted small">{label}</div>
    <div className="fw-semibold text-break">{value || "-"}</div>
  </div>
);

/*
 * EPP > QA > Transaction > QC Order (old qc_order.php): the test of a received lot (GRN or work order receipt).
 * From the menu: the picker opens a completed order of the year (as the old page; the toggle shows a month's orders, every
 * status), with its documents and the Certificate of Analysis print.
 * Opened from a task (`task`): "qc_order" is QC's work (date, lot, test remarks, the observation per specification, the
 * quantities): Save, then Send For Authorization; "qc_conf" shows it with Authorize / Reject (rejecting sends it back to QC).
 * A work order's lot can't be saved while its interim tests aren't authorized.
 */
const EppQcOrder = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getQcOrder response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [results, setResults] = useState({}); // { specCode: observation }
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | save | send | remark | print
  const [view, setView] = useState("form"); // form | list
  const [popup, setPopup] = useState(""); // "" | docs | interim
  const seq = useRef(0);

  const show = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(formOf(res.order, res.today ?? data?.today));
    setResults(resultsOf(res.specs));
    setErrors({});
  };

  const fail = (error) => {
    handleError(error, { context: TITLE, fallback: "Unable to load the QC order." });
    setData((prev) => prev || FAILED);
  };

  const load = async (no = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getQcOrder(no, taskMode), "Unable to load the QC order.");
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
    getQcOrder(taskMode ? task.tranCode : "", taskMode)
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the QC order.")))
      .catch((error) => mine === seq.current && !error?.cancelled && fail(error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const order = data?.order || null;
  const editing = data?.can === "entry" && (!taskMode || task.group === "qc_order");
  const deciding = Boolean(taskMode && task.group === "qc_conf");
  const pending = Number(data?.pendingInterim || 0);

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, order: null, can: "", specs: [], docs: [], interim: [] }));
    setForm(EMPTY);
    setResults({});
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

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const values = () => ({ ...form, results });

  const check = (sending) => {
    const next = qcoErrors(form, results, data.specs || [], data, sending);
    setErrors(next);
    const first = Object.values(next)[0];
    if (first) notifyError(first);
    return !first;
  };

  const save = async () => {
    if (busy || !check(false)) return;
    const done = await run("save", () => saveQcOrder(order.no, values()), "Unable to save the QC order.");
    if (!done) return;
    notifySuccess(done.message);
    show(done.next);
  };

  const send = async () => {
    if (busy || !check(true)) return;
    const yes = await confirmAction("Send for authorization?", `QC Order ${order.no} - ${order.itemName}`);
    if (!yes) return;
    const done = await run("send", () => sendQcOrder(order.no, values()), "Unable to send for authorization.");
    if (!done) return;
    notifySuccess(done.message);
    show(done.next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveRemark = async () => {
    if (busy) return;
    const done = await run("remark", () => saveQcOrderRemark(order.no, form.remarks), "Unable to update the remarks.");
    if (!done) return;
    notifySuccess(done.message);
    setData((p) => ({ ...p, ...done.next }));
  };

  const print = async () => {
    setBusy("print");
    try {
      await printQcCoa(order.no);
    } catch (error) {
      handleError(error, { context: "Print", fallback: "Unable to print the certificate." });
    } finally {
      setBusy("");
    }
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? task.name || TITLE : screenName;
  const specs = data.specs || [];
  const sizes = data.sizes || {};
  const unit = order?.unit ? ` ${order.unit}` : "";
  const failed = order ? (editing ? failedQty(order.quantity, form) : order.rejectedQty) : "";
  const disabled = !editing || Boolean(busy);

  const specColumns = [
    { field: "seq", header: "#", className: "text-center", style: { width: "50px" }, body: (_, o) => o.rowIndex + 1 },
    {
      field: "specCode",
      header: "Test",
      className: "epp-qsp-wrap",
      style: { width: "26%" },
      body: (r) => `${r.specCode}${r.descr ? ` - ${r.descr}` : ""}`,
    },
    {
      field: "expected",
      header: "Standard Limits",
      className: "epp-qsp-wrap",
      style: { width: "36%" },
      body: (r) => r.expected || "-",
    },
    {
      field: "actual",
      header: "Observations",
      className: "epp-qsp-wrap",
      body: (r) =>
        editing ? (
          <div>
            <input
              type="text"
              className="form-control"
              aria-label={`Observation of ${r.specCode}`}
              value={r.typed}
              maxLength={sizes.result || undefined}
              disabled={Boolean(busy)}
              onChange={(e) => {
                const v = e.target.value;
                setResults((p) => ({ ...p, [r.specCode]: v }));
                setErrors((p) => ({ ...p, results: "" }));
              }}
            />
            {r.carried && <div className="form-text">From {data.carriedFrom}</div>}
          </div>
        ) : (
          r.actual || "-"
        ),
    },
  ];

  const orderPart = order && (
    <>
      <div className="row g-3 mb-3">
        <Info label="QC Order No" value={order.no} />
        <Info label="Order Date" value={showDate(order.date)} />
        {order.type === "I" ? (
          <>
            <Info label="Batch No" value={order.batchNo} />
            <Info label="Purchase Order" value={order.poNo} />
            <Info label="GRN No" value={order.receiptNo} />
            <Info label="Receipt Quantity" value={`${order.quantity}${unit}`} />
          </>
        ) : (
          <>
            <Info label="Work Order" value={order.workOrder} />
            <Info label="WO Receipt No" value={order.receiptNo} />
            <Info label="Batch Quantity" value={`${order.quantity}${unit}`} />
          </>
        )}
        <Info label="Item" value={order.itemName} col="col-lg-6 col-md-12" />
        {order.status === "C" && order.lotNoNew && order.lotNoNew !== order.lotNo && (
          <Info label="Lot No (stock)" value={order.lotNoNew} />
        )}
      </div>

      {pending > 0 && (
        <div className="alert alert-danger py-2 text-center">
          <b>{pending} interim test(s) pending authorization.</b>
          {editing && " The test can be saved once they are authorized."}
        </div>
      )}

      <form
        className="epp-vnd-inline-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (editing && !pending) save();
        }}
      >
        <VendorGrid
          fields={[
            ["relDate", "Date", "date", null, true, "col-lg-3 col-md-6"],
            ["lotNo", "AR / Lot No", "text", null, true, "col-lg-3 col-md-6", { disabled: !data.lotEditable }],
            ["remarks", "Test Remarks", "formula", null, false, "col-lg-6 col-md-12"],
          ]}
          values={form}
          setField={setField}
          errors={errors}
          disabled={disabled}
          sizes={{ lotNo: sizes.lotNo, remarks: sizes.remarks }}
          idPrefix="epp-qco"
        />
        {editing && (
          <div className="d-flex justify-content-end mt-2">
            <button type="button" className="btn btn-outline-primary" onClick={saveRemark} disabled={Boolean(busy)}>
              <i className="ti ti-message me-1" />
              {busy === "remark" ? "Updating..." : "Update Remark"}
            </button>
          </div>
        )}

        <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
          <button type="button" className="btn btn-outline-secondary" onClick={() => setPopup("docs")}>
            <i className="ti ti-paperclip me-1" />
            Documents ({(data.docs || []).length})
          </button>
          {order.type === "M" && (
            <button type="button" className="btn btn-outline-secondary" onClick={() => setPopup("interim")}>
              <i className="ti ti-flask me-1" />
              Interim QC Result ({(data.interim || []).length})
            </button>
          )}
        </div>

        <div className="epp-enq-section mt-3">
          <h6>
            <i className="ti ti-flask" /> Tests
            <span className="epp-mst-count">{specs.length}</span>
          </h6>
        </div>
        {errors.results && <div className="text-danger small mb-2">{errors.results}</div>}
        <SDLDataTable
          data={editing ? specs.map((s) => ({ ...s, typed: results[s.specCode] ?? "" })) : specs}
          columns={specColumns}
          dataKey="specCode"
          paginator={false}
          tableStyle={{ width: "100%" }}
          emptyMessage="No specifications for this item. Please add them in QC Item Specs."
        />

        <div className="mt-3">
          <VendorGrid
            fields={[
              ["sampleQty", `QC Sample Quantity${unit}`, "number", null, false, "col-lg-3 col-md-6"],
              ["retQty", `Retention Quantity${unit}`, "number", null, false, "col-lg-3 col-md-6"],
              ["passedQty", `Passed Quantity${unit}`, "number", null, true, "col-lg-3 col-md-6"],
              ["failedQty", `Failed Quantity${unit}`, "number", null, false, "col-lg-3 col-md-6", { disabled: true }],
            ]}
            values={{ ...form, failedQty: failed }}
            setField={setField}
            errors={errors}
            disabled={disabled}
            sizes={{ sampleQty: 15, retQty: 15, passedQty: 15 }}
            idPrefix="epp-qco"
          />
        </div>

        {order.status === "C" && order.authRemarks && (
          <div className="mt-3">
            <span className="text-muted">Authorization remarks: </span>
            {order.authRemarks}
          </div>
        )}

        <div className="epp-vnd-form-actions">
          {editing && !pending && <SaveButton type="submit" isSubmitting={busy === "save"} disabled={Boolean(busy)} />}
          {editing && !pending && data.hasResults && (
            <button type="button" className="btn btn-warning" onClick={send} disabled={Boolean(busy)}>
              <i className="ti ti-send me-1" />
              Send For Authorization
            </button>
          )}
          {order.status === "C" && (
            <button type="button" className="btn btn-primary" onClick={print} disabled={Boolean(busy)}>
              <i className="ti ti-printer me-1" />
              {busy === "print" ? "Opening..." : "Print COA"}
            </button>
          )}
          {!taskMode && <CancelButton onClick={startNew} disabled={busy === "save" || busy === "send"} />}
        </div>
      </form>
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
                  { text: entry?.module.name || "QA" },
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
                    value={order?.no || ""}
                    options={data.orders || []}
                    onChange={(next) => next && next !== order?.no && load(next)}
                    placeholder={`Completed QC Orders (${(data.orders || []).length})`}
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
            <QcoListView onOpen={(no) => load(no)} />
          ) : (
            <>
              {(busy === "save" || busy === "send") && <SDLPageLoader />}
              {order && (
                <div className="epp-enq-info">
                  <span>
                    {order.typeText} <b>{order.receiptNo}</b>
                  </span>
                  {order.lotNo && (
                    <span>
                      Lot <b>{order.lotNo}</b>
                    </span>
                  )}
                  <Badge text={order.statusText} className={QCO_STATUS_BADGE[order.status] || "bg-secondary"} />
                </div>
              )}
              {taskMode && task.group === "qc_order" && task.remarks && task.status === "O" && (
                <div className="alert alert-warning py-2">
                  <b>Sent back:</b> {task.remarks}
                </div>
              )}
              {order ? (
                orderPart
              ) : (
                <div className="text-muted py-4 text-center">
                  Choose a completed QC order above, or open one from its task to enter the test.
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {popup === "docs" && order && (
        <QcoDocsModal
          order={order}
          docs={data.docs || []}
          canEdit={Boolean(data.canDocs)}
          onClose={() => setPopup("")}
          onChanged={(next) => setData((p) => ({ ...p, docs: next.docs, canDocs: next.canDocs }))}
        />
      )}
      {popup === "interim" && order && (
        <QcoInterimModal order={order} tests={data.interim || []} onClose={() => setPopup("")} />
      )}
    </>
  );
};

export default EppQcOrder;
